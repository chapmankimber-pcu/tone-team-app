import Header from "@/components/Header";
import { getMe, supabaseServer, supabaseAdmin } from "@/lib/supabase/server";
import { addGoal, calcKpis, deleteGoal, setCoaching, setTarget, updateProgress } from "./actions";
import Scorecard from "@/components/Scorecard";
import type { KpiRow } from "@/lib/kpiView";

export const maxDuration = 300; // "Calculate" waits for Phorest

const NEEDED = 60; // % retention needed for a price increase (Kimber 2026-11-27)
const STYLES = ["Cheer me on", "Just the numbers", "Push me"] as const;
const TZ = "America/Indianapolis";

type Goal = {
  id: string; staff_id: string | null; metric: "service" | "product" | "rebook" | "custom";
  title: string | null; target: number; progress: number; unit: string | null;
  starts_on: string; ends_on: string; completed_at: string | null;
};
type Ret = { staff_id: string; guests: number; returned: number; window_start: string; window_end: string };

const today = () => new Date().toLocaleDateString("en-CA", { timeZone: TZ });
const short = (d: string) => new Date(d + "T12:00:00Z").toLocaleDateString("en-US", { timeZone: "UTC", month: "short", day: "numeric" });
const money = (n: number) => "$" + Math.round(n).toLocaleString("en-US");
const pct = (r: { guests: number; returned: number }) => (r.guests ? Math.round((r.returned / r.guests) * 100) : 0);
const days = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5) + 1;
const LABEL = { service: "Service sales", product: "Retail sales", rebook: "Rebooking", custom: "" };

/** Where you should be today if you spread the goal evenly over the days. */
function pace(g: Goal, done: number, t: string) {
  if (t < g.starts_on) return `Starts ${short(g.starts_on)}`;
  const total = days(g.starts_on, g.ends_on);
  const gone = Math.min(total, days(g.starts_on, t));
  const expected = (Number(g.target) * gone) / total;
  const left = Math.max(0, total - gone);
  const diff = done - expected;
  const perDay = left ? (Number(g.target) - done) / left : 0;
  const lead = Math.abs(diff) < 1 ? "Right on pace" : diff > 0 ? `${money(diff)} ahead of pace` : `${money(-diff)} behind pace`;
  return left && done < Number(g.target) ? `${lead} · ${money(perDay)}/day for the ${left} days left` : lead;
}

function Bar({ value, target, mark }: { value: number; target: number; mark?: number }) {
  const p = target ? Math.min(100, (value / target) * 100) : 0;
  return (
    <div className={`bar ${p >= 100 ? "g" : ""}`}>
      <i style={{ width: `${p}%` }} />
      {mark !== undefined && <span className="mark" style={{ left: `${mark}%` }} aria-hidden="true" />}
    </div>
  );
}

function RetMeter({ label, r }: { label: string; r: { guests: number; returned: number } }) {
  const p = pct(r);
  return (
    <div className="meter">
      <div className="row"><span>{label}</span><b>{p}%</b></div>
      <div className={`bar ${p >= NEEDED ? "g" : ""}`}>
        <i style={{ width: `${Math.min(100, p)}%` }} />
        <span className="mark" style={{ left: `${NEEDED}%` }} aria-hidden="true" />
      </div>
      <small className="note" style={{ margin: "4px 0 0", display: "block" }}>{r.returned} of {r.guests} guests came back</small>
    </div>
  );
}

function nudge(style: string | undefined, behind: boolean) {
  if (style === "Push me") return behind ? "You're behind. Fill a gap today: one add-on service and one product with every guest." : "Ahead is good. Now raise the bar.";
  if (style === "Just the numbers") return "";
  return behind ? "Every guest is a chance to catch up. You've got this." : "You're doing great. Keep it going!";
}

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const tab = (["active", "upcoming", "done"].includes(sp.tab) ? sp.tab : "active") as "active" | "upcoming" | "done";
  const me = (await getMe())!;
  const isManager = me.role === "manager";
  const t = today();
  const sb = await supabaseServer();

  const [{ data: goalRows }, { data: team }, { data: coach }, { data: latest }, { data: kpiRows }, { data: kpiRun }] = await Promise.all([
    sb.from("goals").select("id, staff_id, metric, title, target, progress, unit, starts_on, ends_on, completed_at").order("starts_on"),
    sb.from("staff").select("id, first_name, role").eq("active", true).order("first_name"),
    sb.from("coaching_style").select("style").eq("staff_id", me.id).maybeSingle(),
    sb.from("stylist_retention").select("as_of").order("as_of", { ascending: false }).limit(1).maybeSingle(),
    sb.from("monthly_kpis").select("*").order("month"),
    isManager ? sb.from("sync_runs").select("step, ok, finished_at, detail").like("step", "kpis%").order("id", { ascending: false }).limit(1).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const kpis = (kpiRows ?? []) as KpiRow[];
  const kpiWho = isManager && sp.who ? sp.who : me.id;
  const goals = (goalRows ?? []).map((g) => ({ ...g, target: Number(g.target), progress: Number(g.progress ?? 0) })) as Goal[];
  const name = new Map((team ?? []).map((s) => [s.id as string, s.first_name as string]));
  const { data: ret } = latest
    ? await sb.from("stylist_retention").select("staff_id, guests, returned, window_start, window_end").eq("as_of", latest.as_of)
    : { data: [] as Ret[] };

  // Sales goals: pick the period running today, else the next one coming up.
  const sales = goals.filter((g) => g.metric === "service" || g.metric === "product");
  const current = sales.filter((g) => g.starts_on <= t && g.ends_on >= t);
  const period = current.length ? current : sales.filter((g) => g.starts_on > t).filter((g, _, a) => g.starts_on === a[0]?.starts_on);
  const from = period[0]?.starts_on, to = period[0]?.ends_on;

  // Sales totals for that period. Team totals use the admin client (totals only, no guest data).
  const totals = new Map<string, { service: number; product: number }>();
  if (from && to && from <= t) {
    const { data: rows } = await supabaseAdmin().from("daily_sales").select("staff_id, service_net, product_net").gte("day", from).lte("day", to);
    for (const r of rows ?? []) {
      const s = totals.get(r.staff_id) ?? { service: 0, product: 0 };
      s.service += Number(r.service_net); s.product += Number(r.product_net);
      totals.set(r.staff_id, s);
    }
  }
  const doneFor = (g: Goal) => {
    if (g.metric === "custom" || g.metric === "rebook") return g.progress;
    const k = g.metric as "service" | "product";
    if (g.staff_id) return totals.get(g.staff_id)?.[k] ?? 0;
    return [...totals.values()].reduce((a, s) => a + s[k], 0);
  };

  const mySales = period.filter((g) => g.staff_id === me.id);
  const mine = (ret ?? []).find((r) => r.staff_id === me.id);
  const teamGoals = goals.filter((g) => g.staff_id === null);
  const custom = goals.filter((g) => g.metric === "custom" && g.staff_id === me.id);
  const bucket = (g: Goal) => (g.completed_at ? "done" : g.starts_on > t ? "upcoming" : g.ends_on < t ? "done" : "active");
  const shown = custom.filter((g) => bucket(g) === tab);
  const style = coach?.style as string | undefined;
  const behind = mySales.some((g) => g.starts_on <= t && doneFor(g) < (g.target * days(g.starts_on, t)) / days(g.starts_on, g.ends_on));
  const win = ret?.[0] ? `Guests first seen ${short(ret[0].window_start)} – ${short(ret[0].window_end)}` : "";

  const GoalCard = ({ g, edit }: { g: Goal; edit?: boolean }) => {
    const done = doneFor(g);
    const isMoney = g.metric === "service" || g.metric === "product";
    const fmt = (n: number) => (isMoney ? money(n) : `${n.toLocaleString("en-US")}${g.unit ? " " + g.unit : ""}`);
    return (
      <div className="meter">
        <div className="row"><span>{g.title || LABEL[g.metric]}</span><b>{fmt(done)} / {fmt(g.target)}</b></div>
        <Bar value={done} target={g.target} />
        <small className="note" style={{ margin: "4px 0 0", display: "block" }}>
          {short(g.starts_on)} – {short(g.ends_on)}{isMoney ? ` · ${pace(g, done, t)}` : g.completed_at ? " · Done 🎉" : ""}
        </small>
        {edit && (
          <form action={updateProgress} style={{ display: "flex", gap: 8, marginTop: 8 }}>
            <input type="hidden" name="id" value={g.id} />
            <input name="progress" inputMode="decimal" defaultValue={g.progress || ""} placeholder="Progress so far" aria-label="Progress so far" />
            <button className="btn" style={{ width: "auto", marginTop: 0, padding: "10px 16px" }}>Save</button>
          </form>
        )}
        {edit && (
          <form action={deleteGoal}><input type="hidden" name="id" value={g.id} /><button className="linkbtn">Remove goal</button></form>
        )}
      </div>
    );
  };

  return (
    <>
      <Header title={isManager ? "Goals" : "My goals"} sub={from ? `${short(from)} – ${short(to!)}` : undefined} />
      <main>
        {/* My sales goals */}
        {me.role !== "support" && (
          <>
            <div className="label">{period[0] && period[0].starts_on > t ? "Coming up" : "This month"}</div>
            <div className="card">
              {mySales.length ? mySales.map((g) => <GoalCard key={g.id} g={g} />) : <p style={{ margin: 0 }}>No sales goals set for you yet.</p>}
              {mySales.length > 0 && nudge(style, behind) && <p style={{ margin: "8px 0 0" }}><b>{nudge(style, behind)}</b></p>}
            </div>
          </>
        )}

        {/* Monthly KPI scorecard (Kimber 2026-11-30) */}
        {me.role !== "support" && (
          <>
            <div className="label">{isManager ? "Monthly scorecard" : "My monthly scorecard"}</div>
            {isManager && (
              <form method="get" style={{ marginBottom: 8 }}>
                <select name="who" defaultValue={kpiWho} aria-label="Whose scorecard">
                  {(team ?? []).filter((s) => s.role !== "support").map((s) => <option key={s.id} value={s.id}>{s.first_name}</option>)}
                </select>
                <button className="minibtn">Show</button>
              </form>
            )}
            <Scorecard rows={kpis.filter((r) => r.staff_id === kpiWho)} style={kpiWho === me.id ? style : "Cheer me on"} />
            {isManager && (
              <details className="card" style={{ marginTop: 10 }}>
                <summary><b>Calculate a month from Phorest</b></summary>
                <p className="note">This runs by itself at about 6 AM on the 1st for the month before. Use this to fill in earlier months or redo one. It takes 1 to 4 minutes, so keep this screen open.</p>
                <form action={calcKpis}>
                  <input type="month" name="month" required defaultValue={(() => { const [y, m] = t.split("-").map(Number); return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`; })()} />
                  <button className="btn">Calculate</button>
                </form>
                {kpiRun && <p className="note">Last run ({kpiRun.step.replace("kpis ", "")}): {kpiRun.ok ? "worked" : kpiRun.ok === false ? `stopped: ${kpiRun.detail}` : "still running or timed out"}.</p>}
              </details>
            )}
          </>
        )}

        {/* Coaching style */}
        <div className="label">How should the app coach you?</div>
        <form action={setCoaching} className="chips">
          {STYLES.map((s) => <button key={s} name="style" value={s} aria-pressed={style === s}>{s}</button>)}
        </form>

        {/* Retention */}
        {me.role !== "support" && (
          <>
            <div className="label">{isManager ? "Retention by stylist" : "Your guest retention"}</div>
            <div className="card">
              {isManager ? (
                ret && ret.length ? [...ret].sort((a, b) => pct(b) - pct(a)).map((r) => <RetMeter key={r.staff_id} label={name.get(r.staff_id) ?? "Stylist"} r={r} />)
                  : <p style={{ margin: 0 }}>Retention updates on the 1st of each month.</p>
              ) : mine ? (
                <>
                  <div className="big-num">{pct(mine)}%</div>
                  <p style={{ margin: "6px 0 0" }}>
                    {pct(mine) >= NEEDED ? "You're at or above 60%. That qualifies you for a price increase." : `${NEEDED - pct(mine)} points to go to reach ${NEEDED}% for a price increase.`}
                  </p>
                  <RetMeter label="Came back within 90 days" r={mine} />
                </>
              ) : <p style={{ margin: 0 }}>Your retention updates on the 1st of each month.</p>}
              {win && <p className="note" style={{ margin: "6px 0 0" }}>{win} · counted on the 1st of each month</p>}
            </div>
            <p className="note">Retention = guests who came back to the same stylist within 90 days. {NEEDED}% or more is needed for a price increase.</p>
          </>
        )}

        {/* Team goals */}
        <div className="label">Team goals</div>
        <div className="card">
          {teamGoals.filter((g) => g.ends_on >= t).length
            ? teamGoals.filter((g) => g.ends_on >= t).map((g) => <GoalCard key={g.id} g={g} edit={isManager && g.metric === "custom"} />)
            : <p style={{ margin: 0 }}>No team goals yet.{isManager ? " Add one below and pick “Whole team”." : ""}</p>}
        </div>

        {/* Personal goals */}
        <div className="label">My personal goals</div>
        <nav className="seg">
          {(["active", "upcoming", "done"] as const).map((k) => (
            <a key={k} href={`/goals?tab=${k}`} aria-pressed={tab === k} className="segbtn">{k === "active" ? "Active" : k === "upcoming" ? "Upcoming" : "Completed"}</a>
          ))}
        </nav>
        <div className="card">
          {shown.length ? shown.map((g) => <GoalCard key={g.id} g={g} edit={tab !== "done" || !!g.completed_at} />) : <p style={{ margin: 0 }}>Nothing here yet.</p>}
        </div>

        <details className="card" style={{ marginTop: 12 }}>
          <summary><b>+ Add a goal</b></summary>
          <form action={addGoal} style={{ marginTop: 10 }}>
            {isManager && (
              <>
                <label>For</label>
                <select name="who" defaultValue="me">
                  <option value="me">Me</option>
                  <option value="team">Whole team</option>
                  {(team ?? []).filter((s) => s.id !== me.id).map((s) => <option key={s.id} value={s.id}>{s.first_name}</option>)}
                </select>
                <label>Type</label>
                <select name="metric" defaultValue="custom">
                  <option value="custom">Custom (track progress by hand)</option>
                  <option value="service">Service sales (from Phorest)</option>
                  <option value="product">Retail sales (from Phorest)</option>
                </select>
              </>
            )}
            <label>Goal</label>
            <input name="title" placeholder="e.g. Post 3 reels a week, finish balayage class" />
            <label>Target number</label>
            <input name="target" inputMode="decimal" required placeholder="e.g. 12" />
            <label>Unit (optional)</label>
            <input name="unit" placeholder="e.g. posts, guests, classes" />
            <label>Starts</label>
            <input name="starts_on" type="date" defaultValue={t} />
            <label>Ends</label>
            <input name="ends_on" type="date" required />
            <button className="btn">Add goal</button>
          </form>
        </details>

        {/* Manager: everyone's sales targets */}
        {isManager && period.length > 0 && (
          <>
            <div className="label">Everyone&apos;s sales goals</div>
            <div className="card">
              {[...new Set(period.map((g) => g.staff_id!))].sort((a, b) => (name.get(a) ?? "").localeCompare(name.get(b) ?? "")).map((id) => (
                <div key={id} style={{ marginBottom: 14 }}>
                  <b>{name.get(id) ?? "Stylist"}</b>
                  {period.filter((g) => g.staff_id === id).map((g) => (
                    <div key={g.id}>
                      <GoalCard g={g} />
                      <form action={setTarget} style={{ display: "flex", gap: 8 }}>
                        <input type="hidden" name="id" value={g.id} />
                        <input name="target" inputMode="decimal" defaultValue={g.target} aria-label={`${LABEL[g.metric]} target for ${name.get(id)}`} />
                        <button className="btn" style={{ width: "auto", marginTop: 0, padding: "10px 16px" }}>Set</button>
                      </form>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </>
        )}
      </main>
    </>
  );
}
