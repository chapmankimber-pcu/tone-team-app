import { notFound, redirect } from "next/navigation";
import Header from "@/components/Header";
import Back from "@/components/Back";
import { getMe, supabaseServer } from "@/lib/supabase/server";
import { stamp } from "@/lib/dates";
import { review } from "../../actions";

async function decide(fd: FormData) {
  "use server";
  if (String(fd.get("decision")) === "redo" && !String(fd.get("note") ?? "").trim()) redirect(`/more/learn/review/${fd.get("id")}?need=note`);
  await review(fd);
  redirect("/more/learn");
}

type F = { id: string; name: string; label: string | null; mime: string | null };

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string>> }) {
  const { id } = await params;
  const sp = await searchParams;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const me = (await getMe())!;
  const sb = await supabaseServer();
  const { data: s } = await sb.from("learn_submissions")
    .select("*, module:module_id(title, kind, checklist, models_required), person:staff_id(first_name, last_name), files:learn_submission_files(id, name, label, mime)")
    .eq("id", id).maybeSingle();
  if (!s) notFound();
  const mod = s.module as unknown as { title: string; kind: string; checklist: string[]; models_required: number };
  const person = s.person as unknown as { first_name: string; last_name: string };
  const files = ((s.files ?? []) as F[]).sort((a, b) => a.name.localeCompare(b.name));
  const imgs = files.filter((f) => f.mime?.startsWith("image/") || /\.(jpe?g|png|heic|heif)$/i.test(f.name));
  const vids = files.filter((f) => !imgs.includes(f));
  const canDecide = me.role === "manager" && s.status === "submitted";
  const status = { submitted: "In review", passed: "Passed", redo: "Redo", done: "Done", uploading: "Still uploading" }[s.status as string];

  return (
    <>
      <Header title={mod?.title ?? "Test-out"} sub={`${person?.first_name ?? ""} · ${stamp(s.created_at)}${s.subject ? ` · ${s.subject}` : ""}`} />
      <main>
        <Back href={me.role === "manager" ? "/more/learn" : `/more/learn/${s.enrollment_id}`} label="Learn" />
        {imgs.length > 0 && (
          <div className="shots">
            {imgs.map((f) => (
              <a key={f.id} href={`/api/learn/file/${f.id}`} target="_blank" rel="noreferrer">
                <img src={`/api/learn/file/${f.id}`} alt={f.label ?? f.name} loading="lazy" />
                <span>{f.label ?? f.name}</span>
              </a>
            ))}
          </div>
        )}
        <div className="card" style={{ marginTop: 10 }}>
          <dl className="kv">
            {s.score && <><dt>Score</dt><dd>{s.score}</dd></>}
            {s.formula && <><dt>Formula / map</dt><dd>{s.formula}</dd></>}
            {s.notes && <><dt>{person?.first_name}&apos;s note</dt><dd>{s.notes}</dd></>}
            {vids.length > 0 && <><dt>Videos</dt><dd>{vids.map((v) => v.name).join(", ")} (open in Drive)</dd></>}
          </dl>
          {s.drive_folder_url && <a className="mini" href={s.drive_folder_url} target="_blank" rel="noreferrer">Open folder in Google Drive ›</a>}
        </div>
        {mod?.checklist?.length > 0 && (
          <div className="card" style={{ marginTop: 10 }}>
            <small className="soft">What to look for</small>
            <ul className="ck">{mod.checklist.map((c) => <li key={c}>{c}</li>)}</ul>
          </div>
        )}
        {canDecide ? (
          <form action={decide} className="card" style={{ marginTop: 10 }}>
            <input type="hidden" name="id" value={id} />
            <label htmlFor="n" style={{ marginTop: 0 }}>Note to {person?.first_name}</label>
            <textarea id="n" name="note" rows={3} placeholder="Optional for Passed, needed for Redo" />
            {sp.need === "note" && <p className="warn">Add a note so {person?.first_name} knows what to change.</p>}
            <div className="row2">
              <button className="btn ghost" name="decision" value="redo">Redo</button>
              <button className="btn" name="decision" value="passed" style={{ background: "var(--sage)" }}>Passed</button>
            </div>
            <p className="note" style={{ textAlign: "center" }}>{person?.first_name} gets a notification either way.</p>
          </form>
        ) : (
          <div className="card" style={{ marginTop: 10 }}>
            <b>{status}</b>{s.reviewed_at ? ` · ${stamp(s.reviewed_at)}` : ""}
            {s.review_note && <p style={{ margin: "6px 0 0" }}>{s.review_note}</p>}
          </div>
        )}
      </main>
    </>
  );
}
