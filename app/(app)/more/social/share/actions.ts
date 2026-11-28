"use server";
import { getMe, supabaseServer } from "@/lib/supabase/server";
import { folder, folderUrl, rootFolder, startUpload, textFile } from "@/lib/google";
import { notify } from "@/lib/push";
import { TZ } from "@/lib/dates";
import { FILE_LABELS, MAX_FILES } from "@/lib/social";

type FileIn = { name: string; mime: string; size: number; label: string };
export type StartIn = { service: string; products: string; guest_tag: string; notes: string; consent: boolean; files: FileIn[] };
export type StartOut = { error: string } | { shareId: string; folderUrl: string; uploads: { url: string; name: string }[] };

const fmt = (o: Intl.DateTimeFormatOptions, d = new Date()) => new Intl.DateTimeFormat("en-US", { timeZone: TZ, ...o }).format(d);
const clean = (s: string) => s.replace(/[\\/:*?"<>|]/g, "-").trim().slice(0, 60);

export async function startShare(input: StartIn): Promise<StartOut> {
  const me = await getMe();
  if (!me) return { error: "Please sign in again." };
  if (!input.consent) return { error: "Check the box to confirm your guest said OK." };
  const service = input.service.trim();
  if (!service) return { error: "Add the service." };
  const files = input.files.filter((f) => /^(image|video)\//.test(f.mime) || /\.(heic|heif|mov|mp4|jpe?g|png)$/i.test(f.name));
  if (!files.length) return { error: "Choose at least one photo or video." };
  if (files.length > MAX_FILES) return { error: `Up to ${MAX_FILES} files per share.` };

  const sb = await supabaseServer();
  const { data: share, error } = await sb.from("social_shares").insert({
    staff_id: me.id, service, products: input.products.trim() || null, guest_tag: input.guest_tag.trim() || null,
    notes: input.notes.trim() || null, consent: true,
  }).select("id").single();
  if (error || !share) return { error: "Couldn't save the share. Try again." };

  try {
    const now = new Date();
    const root = await rootFolder();
    const month = await folder(`${fmt({ year: "numeric" })}-${fmt({ month: "2-digit" })} ${fmt({ month: "long" })}`, root);
    const person = await folder(`${me.first_name} ${me.last_name}`, month);
    const when = `${fmt({ month: "short", day: "numeric" })}, ${fmt({ hour: "numeric", minute: "2-digit" }).replace(" ", "").toLowerCase()}`;
    const shareFolder = await folder(`${when} · ${clean(service)}`, person);

    const counts: Record<string, number> = {};
    const named = files.map((f) => {
      const label = (FILE_LABELS as readonly string[]).includes(f.label) ? f.label : "Finished";
      counts[label] = (counts[label] ?? 0) + 1;
      const ext = (f.name.match(/\.[a-z0-9]{2,5}$/i)?.[0] ?? "").toLowerCase();
      return { ...f, label, name: `${label} ${counts[label]}${ext}` };
    });
    const notes = [
      `Shared by: ${me.first_name} ${me.last_name}`,
      `When: ${fmt({ weekday: "long", month: "long", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" }, now)}`,
      `Service: ${service}`,
      `Products used: ${input.products.trim() || "-"}`,
      `Guest tag: ${input.guest_tag.trim() || "-"}`,
      `Guest consent: Yes (confirmed by ${me.first_name} in the Tone app)`,
      ``, `Notes:`, input.notes.trim() || "-",
      ``, `Files: ${named.map((f) => f.name).join(", ")}`,
    ].join("\n");
    await textFile(shareFolder, "Notes.txt", notes);
    const description = `${service} · ${me.first_name}${input.guest_tag.trim() ? ` · guest ${input.guest_tag.trim()}` : ""}`;
    const uploads = await Promise.all(named.map(async (f) => ({ name: f.name, url: await startUpload(shareFolder, { name: f.name, mime: f.mime, size: f.size, description }) })));
    const url = folderUrl(shareFolder);
    await sb.from("social_shares").update({ drive_folder_id: shareFolder, drive_folder_url: url }).eq("id", share.id);
    return { shareId: share.id, folderUrl: url, uploads };
  } catch (e) {
    await sb.from("social_shares").delete().eq("id", share.id);
    return { error: e instanceof Error ? e.message : "Couldn't reach Google Drive." };
  }
}

export async function finishShare(shareId: string, done: { id: string; name: string; label: string; mime: string; size: number }[], failed: number) {
  const me = await getMe();
  if (!me) return;
  const sb = await supabaseServer();
  if (done.length) {
    await sb.from("social_share_files").insert(done.map((f) => ({ share_id: shareId, drive_file_id: f.id, name: f.name, label: f.label, mime: f.mime, size: f.size })));
  }
  const { data: s } = await sb.from("social_shares").update({ file_count: done.length, status: failed ? "partial" : "done" })
    .eq("id", shareId).select("service").single();
  if (done.length) {
    await notify({ roles: ["manager"] }, {
      title: `${me.first_name} shared work`,
      body: `${s?.service ?? "New photos"}: ${done.length} file${done.length === 1 ? "" : "s"} in Drive`,
      url: "/more/social/shares",
    });
  }
}
