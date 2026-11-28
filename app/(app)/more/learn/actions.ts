"use server";
import { revalidatePath } from "next/cache";
import { getMe, supabaseServer } from "@/lib/supabase/server";
import { folder, folderUrl, startUpload, textFile, trainingFolder } from "@/lib/google";
import { notify } from "@/lib/push";
import { TZ } from "@/lib/dates";
import { FILE_LABELS, MAX_FILES } from "@/lib/learn";

type FileIn = { name: string; mime: string; size: number; label: string };
export type StartIn = {
  enrollmentId: string; moduleId: string; subject: string; formula: string; score: string; notes: string; files: FileIn[];
};
export type StartOut = { error: string } | { subId: string; folderUrl: string | null; uploads: { url: string; name: string }[] };

const fmt = (o: Intl.DateTimeFormatOptions, d = new Date()) => new Intl.DateTimeFormat("en-US", { timeZone: TZ, ...o }).format(d);
const clean = (s: string) => s.replace(/[\\/:*?"<>|]/g, "-").trim().slice(0, 70);

export async function startSubmission(input: StartIn): Promise<StartOut> {
  const me = await getMe();
  if (!me) return { error: "Please sign in again." };
  const sb = await supabaseServer();
  const [{ data: enr }, { data: mod }] = await Promise.all([
    sb.from("learn_enrollments").select("id, staff_id, track_id").eq("id", input.enrollmentId).maybeSingle(),
    sb.from("learn_modules").select("id, title, kind, track_id").eq("id", input.moduleId).maybeSingle(),
  ]);
  if (!enr || enr.staff_id !== me.id) return { error: "That training isn't yours." };
  if (!mod || mod.track_id !== enr.track_id) return { error: "That test-out isn't on your track." };
  if (mod.kind === "week" || mod.kind === "live") return { error: "This one doesn't need a submission." };

  const files = input.files.filter((f) => /^(image|video)\//.test(f.mime) || /\.(heic|heif|mov|mp4|m4v|jpe?g|png)$/i.test(f.name));
  if (files.length > MAX_FILES) return { error: `Up to ${MAX_FILES} files.` };
  if (mod.kind === "model" && !files.some((f) => f.mime.startsWith("image/") || /\.(heic|heif|jpe?g|png)$/i.test(f.name)))
    return { error: "Add your before and after photos." };
  if (mod.kind === "quiz" && !files.length && !input.score.trim() && !input.notes.trim())
    return { error: "Add a screenshot, your score, or your reflection." };

  const { data: sub, error } = await sb.from("learn_submissions").insert({
    enrollment_id: enr.id, module_id: mod.id, staff_id: me.id,
    subject: mod.kind === "model" && (input.subject === "model" || input.subject === "mannequin") ? input.subject : null,
    formula: input.formula.trim() || null, score: input.score.trim() || null, notes: input.notes.trim() || null,
    status: files.length ? "uploading" : "submitted",
  }).select("id").single();
  if (error || !sub) return { error: "Couldn't save it. Try again." };

  if (!files.length) {
    await pingReviewers(me.first_name, mod.title, sub.id);
    revalidatePath("/more/learn");
    return { subId: sub.id, folderUrl: null, uploads: [] };
  }

  try {
    const root = await trainingFolder();
    const person = await folder(`${me.first_name} ${me.last_name}`, root);
    const modFolder = await folder(clean(mod.title), person);
    const when = `${fmt({ month: "short", day: "numeric" })}, ${fmt({ hour: "numeric", minute: "2-digit" }).replace(" ", "").toLowerCase()}`;
    const subFolder = await folder(`${when}${input.subject ? ` · ${input.subject}` : ""}`, modFolder);
    const counts: Record<string, number> = {};
    const named = files.map((f) => {
      const label = (FILE_LABELS as readonly string[]).includes(f.label) ? f.label : "After";
      counts[label] = (counts[label] ?? 0) + 1;
      const ext = (f.name.match(/\.[a-z0-9]{2,5}$/i)?.[0] ?? "").toLowerCase();
      return { ...f, label, name: `${label} ${counts[label]}${ext}` };
    });
    await textFile(subFolder, "Notes.txt", [
      `Trainee: ${me.first_name} ${me.last_name}`,
      `Test-out: ${mod.title}`,
      `When: ${fmt({ weekday: "long", month: "long", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" })}`,
      input.subject ? `On: ${input.subject}` : "",
      input.score.trim() ? `Score: ${input.score.trim()}` : "",
      ``, `Formula / cutting map:`, input.formula.trim() || "-",
      ``, `Notes:`, input.notes.trim() || "-",
    ].filter((l) => l !== "").join("\n"));
    const uploads = await Promise.all(named.map(async (f) => ({
      name: f.name, url: await startUpload(subFolder, { name: f.name, mime: f.mime, size: f.size, description: `${mod.title} · ${me.first_name}` }),
    })));
    const url = folderUrl(subFolder);
    await sb.from("learn_submissions").update({ drive_folder_id: subFolder, drive_folder_url: url }).eq("id", sub.id);
    return { subId: sub.id, folderUrl: url, uploads };
  } catch (e) {
    await sb.from("learn_submissions").delete().eq("id", sub.id);
    return { error: e instanceof Error ? e.message : "Couldn't reach Google Drive." };
  }
}

export async function finishSubmission(subId: string, done: { id: string; name: string; label: string; mime: string; size: number }[], failed: number) {
  const me = await getMe();
  if (!me) return { error: "Please sign in again." };
  const sb = await supabaseServer();
  if (!done.length) {
    await sb.from("learn_submissions").delete().eq("id", subId).eq("status", "uploading");
    return { error: "None of the files uploaded. Try again on Wi-Fi." };
  }
  await sb.from("learn_submission_files").insert(done.map((f) => ({ submission_id: subId, drive_file_id: f.id, name: f.name, label: f.label, mime: f.mime, size: f.size })));
  const { data: s } = await sb.from("learn_submissions").update({ file_count: done.length, status: "submitted" })
    .eq("id", subId).select("module:module_id(title)").single();
  await pingReviewers(me.first_name, (s?.module as unknown as { title: string })?.title ?? "A test-out", subId);
  revalidatePath("/more/learn");
  return { ok: true, failed };
}

async function pingReviewers(first: string, title: string, subId: string) {
  await notify({ roles: ["manager"] }, { title: `${first} sent a test-out`, body: `${title} is ready for review`, url: `/more/learn/review/${subId}` });
}

/** Trainee checks off (or un-checks) a week of to-dos. */
export async function toggleWeek(fd: FormData) {
  const me = await getMe();
  if (!me) return;
  const enrollmentId = String(fd.get("e")), moduleId = String(fd.get("m"));
  const sb = await supabaseServer();
  const { data: enr } = await sb.from("learn_enrollments").select("staff_id").eq("id", enrollmentId).maybeSingle();
  if (!enr || enr.staff_id !== me.id) return;
  const { data: existing } = await sb.from("learn_submissions").select("id").eq("enrollment_id", enrollmentId).eq("module_id", moduleId).eq("status", "done");
  if (existing?.length) await sb.from("learn_submissions").delete().in("id", existing.map((x) => x.id));
  else await sb.from("learn_submissions").insert({ enrollment_id: enrollmentId, module_id: moduleId, staff_id: me.id, status: "done" });
  revalidatePath(`/more/learn/${enrollmentId}`);
}

/** Kimber marks Passed or Redo. */
export async function review(fd: FormData) {
  const me = await getMe();
  if (me?.role !== "manager") return;
  const id = String(fd.get("id"));
  const decision = String(fd.get("decision")) === "passed" ? "passed" : "redo";
  const note = String(fd.get("note") ?? "").trim() || null;
  const sb = await supabaseServer();
  const { data: s } = await sb.from("learn_submissions")
    .update({ status: decision, review_note: note, reviewed_by: me.id, reviewed_at: new Date().toISOString() })
    .eq("id", id).select("staff_id, enrollment_id, module:module_id(title)").single();
  if (s) {
    const title = (s.module as unknown as { title: string })?.title ?? "Your test-out";
    await notify({ staffIds: [s.staff_id] }, {
      title: decision === "passed" ? "Passed!" : "Redo requested",
      body: decision === "passed" ? `${title}: signed off by ${me.first_name}${note ? `. "${note}"` : ""}` : `${title}: ${note ?? "see Kimber's note"}`,
      url: `/more/learn/${s.enrollment_id}`,
    });
  }
  revalidatePath("/more/learn");
}

/** Kimber marks an in-person item (check-in, live check, trainer level) as passed, or undoes it. */
export async function markLive(fd: FormData) {
  const me = await getMe();
  if (me?.role !== "manager") return;
  const enrollmentId = String(fd.get("e")), moduleId = String(fd.get("m"));
  const sb = await supabaseServer();
  const { data: enr } = await sb.from("learn_enrollments").select("staff_id").eq("id", enrollmentId).single();
  if (!enr) return;
  const { data: existing } = await sb.from("learn_submissions").select("id").eq("enrollment_id", enrollmentId).eq("module_id", moduleId).eq("status", "passed");
  if (existing?.length) await sb.from("learn_submissions").delete().in("id", existing.map((x) => x.id));
  else await sb.from("learn_submissions").insert({
    enrollment_id: enrollmentId, module_id: moduleId, staff_id: enr.staff_id, status: "passed",
    reviewed_by: me.id, reviewed_at: new Date().toISOString(), review_note: String(fd.get("note") ?? "").trim() || null,
  });
  revalidatePath(`/more/learn/${enrollmentId}`);
}
