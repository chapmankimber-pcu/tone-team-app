import { notFound } from "next/navigation";
import Header from "@/components/Header";
import Back from "@/components/Back";
import { getMe, supabaseServer } from "@/lib/supabase/server";
import { stamp } from "@/lib/dates";
import { moduleState, progress, sections, KIND_LABEL, type Enrollment, type Module, type Sub } from "@/lib/learn";
import { markLive, toggleWeek } from "../actions";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const me = (await getMe())!;
  const isManager = me.role === "manager";
  const sb = await supabaseServer();
  const { data: e } = await sb.from("learn_enrollments").select("*").eq("id", id).maybeSingle();
  if (!e) notFound(); // not theirs (row level security) or gone
  const enr = e as Enrollment;
  const [{ data: mods }, { data: subs }, { data: track }, { data: person }, { data: mentor }] = await Promise.all([
    sb.from("learn_modules").select("*").eq("track_id", enr.track_id).eq("active", true).order("sort"),
    sb.from("learn_submissions").select("*").eq("enrollment_id", id).order("created_at", { ascending: false }),
    sb.from("learn_tracks").select("name, notion_url").eq("id", enr.track_id).single(),
    sb.from("staff").select("first_name, last_name").eq("id", enr.staff_id).single(),
    enr.mentor_ids?.length ? sb.from("staff").select("first_name").in("id", enr.mentor_ids) : Promise.resolve({ data: [] as { first_name: string }[] }),
  ]);
  const M = (mods ?? []) as Module[];
  const libIds = M.map((m) => m.library_id).filter(Boolean) as string[];
  const { data: libs } = libIds.length ? await sb.from("learn_library").select("id, name, url, login").in("id", libIds) : { data: [] as { id: string; name: string; url: string | null; login: string | null }[] };
  const lib = new Map((libs ?? []).map((l) => [l.id, l]));
  const S = (subs ?? []) as Sub[];
  const own = enr.staff_id === me.id;
  const p = progress(M, S);
  const notion = enr.notion_url || track?.notion_url;
  // Someone with their own Notion hub works in that copy, so lessons open there. Deep links only point into the master.
  // Outside-education steps open the resource's own site instead.
  const lessonUrl = (m: Module) => (m.library_id ? lib.get(m.library_id)?.url ?? null : enr.notion_url || m.notion_url || track?.notion_url || null);
  const next = M.find((m) => !moduleState(m, S).done);
  const redos = M.map((m) => ({ m, st: moduleState(m, S) })).filter((x) => x.st.redo);

  return (
    <>
      <Header title={own ? "My training" : person?.first_name ?? "Training"} sub={`${track?.name ?? ""} track${enr.status === "paused" ? " · paused" : ""}`} />
      <main>
        <Back href="/more/learn" label="Learn" />
        <div className="card">
          <div className="r2"><small className="soft">Signed off</small>{mentor?.length ? <small className="soft">Mentor{mentor.length > 1 ? "s" : ""}: {mentor.map((x) => x.first_name).join(", ")}</small> : null}</div>
          <div className="r2"><span className="big-num">{p.done} <small className="soft" style={{ font: "400 18px var(--sans)" }}>of {p.total}</small></span><small className="soft">Since {stamp(enr.started_on + "T12:00:00Z").split(",")[0]}</small></div>
          <div className="bar g"><i style={{ width: `${Math.max(2, p.pct)}%` }} /></div>
        </div>

        {next && (
          <div className="card" style={{ marginTop: 10 }}>
            <small className="soft">Up next</small>
            <div style={{ font: "400 19px/1.25 var(--serif)", margin: "2px 0 8px" }}>{next.title}</div>
            {lessonUrl(next) && <a className="ntn" href={lessonUrl(next)!} target="_blank" rel="noreferrer"><i>{next.library_id ? "↗" : "N"}</i><span>{next.library_id ? `Open ${next.title}` : "Open the lesson in Notion"}</span></a>}
            {next.library_id && <small className="soft" style={{ display: "block", marginTop: 6 }}>The login is under Learn → Library.</small>}
          </div>
        )}

        {redos.map(({ m, st }) => (
          <div key={m.id} className="redo"><b>Redo · {m.title}</b><br />{st.redo?.review_note ?? "Kimber asked for another try."}</div>
        ))}

        {sections(M).map(([sec, list]) => (
          <section key={sec}>
            <div className="label">{sec}</div>
            <div className="card" style={{ padding: "4px 16px" }}>
              {list.map((m) => {
                const st = moduleState(m, S);
                const tag = st.done ? "ok" : st.redo ? "hot" : st.pending ? "low" : "";
                return (
                  <div key={m.id} className="li">
                    <span className="tx">
                      {lessonUrl(m) ? <a href={lessonUrl(m)!} target="_blank" rel="noreferrer"><b>{m.title}</b></a> : <b>{m.title}</b>}
                      {m.kind === "model" ? (
                        <span className="dots">
                          {Array.from({ length: st.needed }, (_, i) => (
                            <i key={i} className={i < st.passed ? "on" : i < st.passed + st.pending ? "w" : ""}>{i + 1}</i>
                          ))}
                        </span>
                      ) : <small>{KIND_LABEL[m.kind]}</small>}
                    </span>
                    <span className="acts">
                      <span className={`tag ${tag}`}>{st.label}</span>
                      {own && m.kind === "week" && (
                        <form action={toggleWeek}><input type="hidden" name="e" value={id} /><input type="hidden" name="m" value={m.id} />
                          <button className="minibtn">{st.done ? "Undo" : "Mark done"}</button></form>
                      )}
                      {own && (m.kind === "model" || m.kind === "quiz") && !st.done && (
                        <a className="minibtn dark" href={`/more/learn/submit?e=${id}&m=${m.id}`}>Submit</a>
                      )}
                      {isManager && m.kind === "live" && (
                        <form action={markLive}><input type="hidden" name="e" value={id} /><input type="hidden" name="m" value={m.id} />
                          <button className={`minibtn${st.done ? "" : " dark"}`}>{st.done ? "Undo" : "Mark passed"}</button></form>
                      )}
                    </span>
                  </div>
                );
              })}
            </div>
          </section>
        ))}

        {S.filter((s) => s.status !== "done" && s.status !== "uploading").length > 0 && (
          <>
            <div className="label">History</div>
            <div className="card" style={{ padding: "4px 16px" }}>
              {S.filter((s) => s.status !== "done" && s.status !== "uploading").slice(0, 30).map((s) => {
                const m = M.find((x) => x.id === s.module_id);
                const body = (
                  <>
                    <span className="tx"><b>{m?.title ?? "Test-out"}</b><small>{stamp(s.created_at)}{s.subject ? ` · ${s.subject}` : ""}{s.review_note ? ` · "${s.review_note}"` : ""}</small></span>
                    <span className={`tag ${s.status === "passed" ? "ok" : s.status === "redo" ? "hot" : "low"}`}>{s.status === "submitted" ? "In review" : s.status === "passed" ? "Passed" : "Redo"}</span>
                  </>
                );
                return isManager
                  ? <a key={s.id} className="li" href={`/more/learn/review/${s.id}`}>{body}</a>
                  : <div key={s.id} className="li">{body}</div>;
              })}
            </div>
          </>
        )}
        {notion && <p className="note"><a href={notion} target="_blank" rel="noreferrer">Open the full {own ? "hub" : "track"} in Notion ›</a></p>}
      </main>
    </>
  );
}
