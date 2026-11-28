import { revalidatePath } from "next/cache";
import Header from "@/components/Header";
import Back from "@/components/Back";
import IdeaCard from "@/components/IdeaCard";
import { getMe, supabaseServer } from "@/lib/supabase/server";
import { shortDay, todayISO } from "@/lib/dates";
import { KINDS, addDays, monthNow, weekStart } from "@/lib/social";

async function addPlan(fd: FormData) {
  "use server";
  const me = await getMe();
  const idea = String(fd.get("idea") ?? "").trim();
  const kind = String(fd.get("kind") ?? "Post");
  const day = String(fd.get("day") ?? "");
  if (!me || !idea || !/^\d{4}-\d{2}-\d{2}$/.test(day) || !(KINDS as readonly string[]).includes(kind)) return;
  const sb = await supabaseServer();
  await sb.from("social_plan").insert({ staff_id: me.id, idea: idea.slice(0, 300), kind, plan_day: day });
  revalidatePath("/more/social");
}
async function togglePosted(fd: FormData) {
  "use server";
  const sb = await supabaseServer();
  const undo = fd.get("undo") === "1";
  await sb.from("social_plan").update({ posted_at: undo ? null : new Date().toISOString() }).eq("id", String(fd.get("id")));
  revalidatePath("/more/social");
}
async function removePlan(fd: FormData) {
  "use server";
  const sb = await supabaseServer();
  await sb.from("social_plan").delete().eq("id", String(fd.get("id")));
  revalidatePath("/more/social");
}
async function logStory() {
  "use server";
  const me = await getMe();
  if (!me) return;
  const sb = await supabaseServer();
  await sb.from("social_plan").insert({ staff_id: me.id, idea: "Story posted", kind: "Story", plan_day: todayISO(), posted_at: new Date().toISOString() });
  revalidatePath("/more/social");
}

function Meter({ label, have, want }: { label: string; have: number; want: number }) {
  if (!want) return null;
  return (
    <div className="meter">
      <div className="row"><span>{label}</span><b>{have} of {want}</b></div>
      <div className={`bar ${have >= want ? "g" : ""}`}><i style={{ width: `${Math.min(100, (have / want) * 100)}%` }} /></div>
    </div>
  );
}

export default async function Page() {
  const me = (await getMe())!;
  const sb = await supabaseServer();
  const today = todayISO();
  const wk = weekStart();
  const month = monthNow();
  const [{ data: ideas }, { data: goal }, { data: plan }, { count: shares }] = await Promise.all([
    sb.from("social_ideas").select("idea, how, kind, months").eq("active", true).contains("roles", [me.role]),
    sb.from("social_goals").select("feed_per_week, story_days_per_week, shares_per_week, note").eq("role", me.role).maybeSingle(),
    sb.from("social_plan").select("id, idea, kind, plan_day, posted_at").eq("staff_id", me.id).gte("plan_day", addDays(wk, -14)).order("plan_day").order("created_at"),
    sb.from("social_shares").select("id", { count: "exact", head: true }).eq("staff_id", me.id).gte("created_at", new Date(wk + "T05:00:00Z").toISOString()),
  ]);
  const fit = (ideas ?? []).filter((x) => !x.months || x.months.includes(month)).map((x) => ({ idea: x.idea, how: x.how, kind: x.kind, seasonal: !!x.months }));
  const thisWeek = (plan ?? []).filter((p) => p.plan_day >= wk && p.plan_day <= addDays(wk, 6) && p.posted_at);
  const feed = thisWeek.filter((p) => p.kind !== "Story").length;
  const storyDays = new Set(thisWeek.filter((p) => p.kind === "Story").map((p) => p.plan_day)).size;
  const upcoming = (plan ?? []).filter((p) => p.plan_day >= wk && !(p.idea === "Story posted" && p.posted_at));
  const missed = (plan ?? []).filter((p) => p.plan_day < wk && !p.posted_at);
  const storyToday = (plan ?? []).some((p) => p.kind === "Story" && p.plan_day === today && p.posted_at);

  return (
    <>
      <Header title="Social media" sub="Ideas for what to post" />
      <main>
        <Back />
        <IdeaCard ideas={fit} start={Math.floor(Math.random() * Math.max(1, fit.length))} today={today} add={addPlan} />
        <a className="share-btn" href="/more/social/share">📸 Share my work with Tone</a>

        <div className="label">My posting goal this week</div>
        <div className="card">
          {goal ? (
            <>
              <Meter label="Feed posts and reels" have={feed} want={goal.feed_per_week} />
              <Meter label="Days with a story" have={storyDays} want={goal.story_days_per_week} />
              <Meter label="Work shared with Tone" have={shares ?? 0} want={goal.shares_per_week} />
              {goal.note && <p className="note" style={{ margin: "8px 0 0" }}>{goal.note}</p>}
            </>
          ) : <p style={{ margin: 0 }}>No posting goal set for your role yet.</p>}
          <form action={logStory}>
            <button className="minibtn dark" disabled={storyToday}>{storyToday ? "Story logged today ✓" : "I posted a story today"}</button>
          </form>
          <p className="note" style={{ margin: "8px 0 0" }}>Feed posts count when you check them off in your plan. Shares count automatically.</p>
        </div>

        <div className="label">My plan</div>
        <div className="card">
          {upcoming.length ? upcoming.map((p) => (
            <div className={`li ${p.posted_at ? "off" : ""}`} key={p.id}>
              <form action={togglePosted}>
                <input type="hidden" name="id" value={p.id} />
                <input type="hidden" name="undo" value={p.posted_at ? "1" : "0"} />
                <button className="minibtn" style={{ margin: 0 }} aria-label={p.posted_at ? "Mark not posted" : "Mark posted"}>{p.posted_at ? "↺" : "✓"}</button>
              </form>
              <span className="tx"><b>{p.idea}</b><small>{p.plan_day === today ? "Today" : shortDay(p.plan_day)} · {p.kind}{p.posted_at ? " · posted" : ""}</small></span>
              <form action={removePlan}><input type="hidden" name="id" value={p.id} /><button className="linkbtn" aria-label="Remove">Remove</button></form>
            </div>
          )) : <p style={{ margin: 0 }}>Nothing planned yet. Tap <b>Add to my plan</b> on an idea, or add your own below.</p>}
          {missed.length > 0 && <p className="note" style={{ margin: "10px 0 0" }}>{missed.length} planned post{missed.length === 1 ? "" : "s"} from the last two weeks weren&apos;t checked off.</p>}
          <details style={{ marginTop: 12 }}>
            <summary className="note" style={{ margin: 0 }}>+ Add my own idea</summary>
            <form action={addPlan}>
              <label htmlFor="oi">Idea</label>
              <input id="oi" name="idea" placeholder="What will you post?" required />
              <div className="row2">
                <div><label htmlFor="ok">Type</label><select id="ok" name="kind">{KINDS.map((k) => <option key={k}>{k}</option>)}</select></div>
                <div><label htmlFor="od">Day</label><input id="od" type="date" name="day" defaultValue={today} required /></div>
              </div>
              <button className="btn">Add to my plan</button>
            </form>
          </details>
        </div>

        <div className="label">Post ideas</div>
        <div className="card">
          {KINDS.map((k) => {
            const list = fit.filter((x) => x.kind === k);
            return list.length ? (
              <details key={k} className="ideas">
                <summary><b>{k === "Story" ? "Stories" : `${k}s`}</b> <span className="note">({list.length})</span></summary>
                <ul>{list.map((x) => <li key={x.idea}>{x.idea}{x.seasonal && <span className="tag low">this month</span>}</li>)}</ul>
              </details>
            ) : null;
          })}
        </div>

        {me.role === "manager" && (
          <>
            <div className="label">Managers</div>
            <div className="q">
              <a href="/more/social/shares">🖼️ Team shares</a>
              <a href="/more/social/manage">✏️ Ideas, goals & Drive</a>
            </div>
          </>
        )}
      </main>
    </>
  );
}
