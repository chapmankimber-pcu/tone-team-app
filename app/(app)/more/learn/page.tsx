import Header from "@/components/Header";
import Back from "@/components/Back";
import { getMe, supabaseServer } from "@/lib/supabase/server";
import { stamp } from "@/lib/dates";
import { moduleState, progress, referenceTracks, sections, type Enrollment, type Module, type Sub } from "@/lib/learn";

type Person = { id: string; first_name: string; last_name: string };
type Lib = { id: string; name: string; what: string | null; url: string | null; login: string | null; password: string | null; notes: string | null };

export default async function Page() {
  const me = (await getMe())!;
  const isManager = me.role === "manager";
  const sb = await supabaseServer();
  // Row level security already limits this to: my own, my mentees', or everyone's for managers.
  const [{ data: enrs }, { data: mods }, { data: subs }, { data: tracks }, { data: staff }, { data: lib }, { count: reqCount }] = await Promise.all([
    sb.from("learn_enrollments").select("*").neq("status", "graduated"),
    sb.from("learn_modules").select("*").eq("active", true),
    sb.from("learn_submissions").select("id, enrollment_id, module_id, staff_id, status, created_at, score, subject, file_count"),
    sb.from("learn_tracks").select("id, name").order("sort"),
    sb.from("staff").select("id, first_name, last_name").eq("active", true),
    sb.from("learn_library").select("*").order("sort"),
    isManager ? sb.from("learn_requests").select("id", { count: "exact", head: true }).eq("status", "pending") : Promise.resolve({ count: 0 }),
  ]);
  const E = (enrs ?? []) as Enrollment[];
  const M = (mods ?? []) as Module[];
  const S = (subs ?? []) as Sub[];
  const P = new Map((staff ?? []).map((p: Person) => [p.id, p]));
  const T = new Map((tracks ?? []).map((t) => [t.id as string, t.name as string]));
  const L = (lib ?? []) as Lib[];

  const mine = E.filter((e) => e.staff_id === me.id);
  const others = E.filter((e) => e.staff_id !== me.id);
  const queue = isManager ? S.filter((s) => s.status === "submitted").sort((a, b) => a.created_at.localeCompare(b.created_at)) : [];
  const modTitle = new Map(M.map((m) => [m.id, m]));

  const card = (e: Enrollment) => {
    const p = progress(M.filter((m) => m.track_id === e.track_id), S.filter((s) => s.enrollment_id === e.id));
    const who = P.get(e.staff_id);
    return (
      <a key={e.id} href={`/more/learn/${e.id}`} className="card lcard">
        <span className="r"><b className="nm">{e.staff_id === me.id ? T.get(e.track_id) : who?.first_name}</b><span className="tag">{e.staff_id === me.id ? `Started ${stamp(e.started_on + "T12:00:00Z").split(",")[0]}` : T.get(e.track_id)}</span></span>
        <small>{p.done} of {p.total} signed off{e.status === "paused" ? " · paused" : ""}</small>
        <div className="bar g"><i style={{ width: `${Math.max(2, p.pct)}%` }} /></div>
      </a>
    );
  };

  return (
    <>
      <Header title="Learn" sub={isManager ? "Training, test-outs and sign-offs" : "Your training and test-outs"} />
      <main>
        <Back />
        <a href="/more/huddles" className="note" style={{ display: "inline-block", margin: "0 0 10px" }}>▶︎ Weekly huddles ›</a>
        {isManager && (
          <>
            <div className="label">Needs review ({queue.length})</div>
            <div className="card" style={{ padding: "4px 16px" }}>
              {queue.length ? queue.map((s) => {
                const m = modTitle.get(s.module_id);
                return (
                  <a key={s.id} className="rv" href={`/more/learn/review/${s.id}`}>
                    <span className="th">{m?.kind === "model" ? "✂" : m?.kind === "quiz" ? "Quiz" : "•"}</span>
                    <span className="tx"><b>{m?.title ?? "Test-out"}</b><small>{P.get(s.staff_id)?.first_name} · {stamp(s.created_at)}{s.score ? ` · ${s.score}` : ""}</small></span>
                    <span className="pill">Review</span>
                  </a>
                );
              }) : <p style={{ margin: "12px 0" }}>Nothing waiting. Nice.</p>}
            </div>
          </>
        )}

        {mine.length > 0 && (
          <>
            <div className="label">My training</div>
            {mine.map((e) => {
              const mods = sections(M.filter((m) => m.track_id === e.track_id)).flatMap(([, l]) => l);
              const subs = S.filter((s) => s.enrollment_id === e.id);
              const open = mods.filter((m) => (m.kind === "model" || m.kind === "quiz") && !moduleState(m, subs).done);
              const nextUp = open.find((m) => !moduleState(m, subs).pending) ?? open[0];
              return (
                <div key={e.id}>
                  {card(e)}
                  <div className="card submitbox">
                    <b>Submit a test-out</b>
                    <small>Photos, formulas, maps, clips or quiz scores go here. Kimber gets a notification to review.</small>
                    {nextUp && <a className="btn" href={`/more/learn/submit?e=${e.id}&m=${nextUp.id}`}>Submit {nextUp.title}</a>}
                    <a className="btn ghost" href={`/more/learn/${e.id}`}>Pick a different test-out</a>
                  </div>
                </div>
              );
            })}
          </>
        )}
        {!isManager && mine.length === 0 && (
          <div className="card"><p style={{ margin: 0 }}>You&apos;re not on a training track right now. You can still look through your programs and the library below.</p></div>
        )}

        {others.length > 0 && (
          <>
            <div className="label">{isManager ? "In training" : "People I mentor"}</div>
            {others.sort((a, b) => (P.get(a.staff_id)?.first_name ?? "").localeCompare(P.get(b.staff_id)?.first_name ?? "")).map(card)}
          </>
        )}

        <div className="label">Outside classes</div>
        <div className="card" style={{ padding: "4px 16px" }}>
          <a className="li" href="/more/learn/request"><span className="tx"><b>Request an outside class</b><small>See your education allowance and ask Kimber</small></span><span className="soft">›</span></a>
          {isManager && <a className="li" href="/more/learn/requests"><span className="tx"><b>Class requests{reqCount ? ` (${reqCount} waiting)` : ""}</b><small>Approve outside education</small></span><span className="soft">›</span></a>}
        </div>
        {isManager && <a className="btn ghost" href="/more/learn/manage">Manage tracks, people and library</a>}

        <div className="label">Programs</div>
        <div className="card" style={{ padding: "4px 16px" }}>
          {referenceTracks(me).map((t) => (
            <a key={t} className="li" href={`/more/learn/track/${t}`}><span className="tx"><b>{T.get(t)}</b><small>See what&apos;s in it and open the lessons</small></span><span className="soft">›</span></a>
          ))}
        </div>

        <div className="label">Library</div>
        <div className="card" style={{ padding: "4px 16px" }}>
          {L.length ? L.map((x) => (
            <details key={x.id} className="lib">
              <summary><span className="tx"><b>{x.name}</b>{x.what && <small style={{ whiteSpace: "pre-wrap" }}>{x.what}</small>}</span></summary>
              {x.url && <a className="mini" href={x.url} target="_blank" rel="noreferrer">Open site ›</a>}
              {(x.login || x.password) && (
                <dl>
                  {x.login && <><dt>Login</dt><dd>{x.login}</dd></>}
                  {x.password && <><dt>Password</dt><dd>{x.password}</dd></>}
                </dl>
              )}
              {x.notes && <p className="note" style={{ margin: "6px 0 0", whiteSpace: "pre-wrap" }}>{x.notes}</p>}
              {!x.url && !x.login && !x.notes && !x.what && <p className="note" style={{ margin: "6px 0 0" }}>Details coming soon.</p>}
            </details>
          )) : <p>Nothing here yet.</p>}
        </div>
        <p className="note">Lessons live in Notion. This app keeps your progress and test-outs. Associates visit every Library resource during training; everyone else can use them anytime.</p>
      </main>
    </>
  );
}
