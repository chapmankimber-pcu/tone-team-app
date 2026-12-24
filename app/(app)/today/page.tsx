import Header from "@/components/Header";
import { getMe, supabaseAdmin, supabaseServer } from "@/lib/supabase/server";
import { appointmentsCached, clientName, listServices, type Appointment } from "@/lib/phorest";
import { todayISO } from "@/lib/dates";
import { pickFocus } from "@/lib/focus";
import { misses, type KpiRow } from "@/lib/kpiView";
import { closing, YEAR, YEAR_END } from "@/lib/wrapped";

export const dynamic = "force-dynamic";

const addDays = (iso: string, n: number) => new Date(Date.parse(iso) + n * 86400000).toISOString().slice(0, 10);
const dayLabel = (iso: string, opts: Intl.DateTimeFormatOptions) => new Date(iso + "T12:00:00Z").toLocaleDateString("en-US", { timeZone: "UTC", ...opts });
const money = (n: number) => "$" + Math.round(n).toLocaleString("en-US");

/** "09:30:00.000" or "2026-11-28T09:30:00" -> minutes after midnight */
function mins(t: string): number {
  const m = t.match(/(\d{1,2}):(\d{2})/);
  return m ? Number(m[1]) * 60 + Number(m[2]) : 0;
}
function clock(m: number): string {
  const h = Math.floor(m / 60), mm = String(m % 60).padStart(2, "0");
  return `${((h + 11) % 12) + 1}:${mm}`;
}

type Visit = { staffId: string; clientId: string; start: number; end: number; services: string[]; price: number; rebooked: boolean; name: string };

/** One row per guest per stylist: Phorest makes one appointment per service. */
function visits(day: Appointment[], future: Appointment[]): Omit<Visit, "name">[] {
  const live = (a: Appointment) => a.activationState !== "CANCELED" && !a.deleted;
  const ahead = new Set(future.filter(live).map((a) => `${a.staffId}|${a.clientId}`));
  const by = new Map<string, Omit<Visit, "name">>();
  for (const a of day.filter(live)) {
    if (!a.clientId) continue;
    const k = `${a.staffId}|${a.clientId}`;
    const v = by.get(k) ?? { staffId: a.staffId, clientId: a.clientId, start: 24 * 60, end: 0, services: [], price: 0, rebooked: ahead.has(k) };
    v.start = Math.min(v.start, mins(a.startTime));
    v.end = Math.max(v.end, mins(a.endTime));
    if (a.serviceName) v.services.push(a.serviceName);
    v.price += a.price ?? 0;
    by.set(k, v);
  }
  return [...by.values()].sort((a, b) => a.start - b.start);
}

async function withNames(vs: Omit<Visit, "name">[]): Promise<Visit[]> {
  const ids = [...new Set(vs.map((v) => v.clientId))];
  const names = new Map<string, string>();
  for (let i = 0; i < ids.length; i += 8) {
    const chunk = ids.slice(i, i + 8);
    const got = await Promise.all(chunk.map(clientName));
    chunk.forEach((id, j) => names.set(id, got[j]));
  }
  return vs.map((v) => ({ ...v, name: names.get(v.clientId) ?? "Guest" }));
}

function Appt({ v }: { v: Visit }) {
  return (
    <div className="appt">
      <time>{clock(v.start)}<small>{v.end > v.start ? `${v.end - v.start} min` : ""}</small></time>
      <div>
        <b>{v.name}</b>
        {v.price > 0 && <span className="pr">{money(v.price)}</span>}
        <div>{v.services.join(" + ")}</div>
        <span className={`tag ${v.rebooked ? "ok" : "hot"}`}>{v.rebooked ? "Rebooked ✓" : "Not rebooked"}</span>
      </div>
    </div>
  );
}

export default async function Page({ searchParams }: { searchParams: Promise<{ d?: string }> }) {
  const me = await getMe();
  if (!me) return null;
  const today = todayISO();
  const { d } = await searchParams;
  const day = d && /^\d{4}-\d{2}-\d{2}$/.test(d) && d >= today && d <= addDays(today, 7) ? d : today;
  const salonView = me.role !== "stylist";
  const sb = await supabaseServer();

  const strip = (
    <>
      <nav className="days" aria-label="Pick a day">
        {Array.from({ length: 8 }, (_, i) => addDays(today, i)).map((x, i) => (
          <a key={x} href={`/today?d=${x}`} aria-current={x === day ? "true" : undefined}>
            <span>{i ? dayLabel(x, { weekday: "short" }) : "Today"}</span>
            <b>{dayLabel(x, { day: "numeric" })}</b>
          </a>
        ))}
      </nav>
      <div className="upd">
        <span>Live from Phorest</span>
        <a className="mini" href={`/today?d=${day}`}>Refresh</a>
      </div>
    </>
  );
  const sub = dayLabel(day, { weekday: "long", month: "short", day: "numeric" });

  let all: Omit<Visit, "name">[];
  try {
    const [dayAppts, ...futureChunks] = await Promise.all([
      appointmentsCached(day, day),
      appointmentsCached(addDays(day, 1), addDays(day, 30)),
      appointmentsCached(addDays(day, 31), addDays(day, 60)),
      appointmentsCached(addDays(day, 61), addDays(day, 90)),
    ]);
    all = visits(dayAppts, futureChunks.flat());
  } catch {
    return (
      <>
        <Header title={salonView ? "Today at Tone" : "Your day"} sub={sub} />
        <main>{strip}<p className="warn">Couldn&apos;t reach Phorest just now. Tap Refresh in a minute.</p></main>
      </>
    );
  }

  const { data: team } = await sb.from("staff").select("id, first_name, phorest_staff_id").eq("active", true);
  const nameFor = new Map((team ?? []).filter((s) => s.phorest_staff_id).map((s) => [s.phorest_staff_id as string, s.first_name as string]));

  // ---------- Whole salon (managers and support) ----------
  if (salonView) {
    const vs = await withNames(all.filter((v) => nameFor.has(v.staffId)));
    const stylists = [...new Set(vs.map((v) => v.staffId))].sort((a, b) => nameFor.get(a)!.localeCompare(nameFor.get(b)!));
    const total = vs.reduce((a, v) => a + v.price, 0);
    return (
      <>
        <Header title="Today at Tone" sub={`${sub} · ${stylists.length} working`} />
        <main>
          {strip}
          <div className="stats">
            <div className="st big"><small>On the books</small><b>{money(total)}</b></div>
            <div className="st"><small>Guests</small><b>{vs.length}</b></div>
            <div className="st"><small>To rebook</small><b>{vs.filter((v) => !v.rebooked).length}</b></div>
          </div>
          {stylists.length === 0 && <div className="card"><p style={{ margin: 0 }}>No guests booked this day.</p></div>}
          {stylists.map((s) => (
            <section key={s}>
              <div className="label">{nameFor.get(s)}</div>
              <div className="card">{vs.filter((v) => v.staffId === s).map((v) => <Appt key={v.clientId} v={v} />)}</div>
            </section>
          ))}
          <p className="note">On the books = Phorest prices of booked services. Rebooked = has a future visit with the same stylist in the next 90 days.</p>
        </main>
      </>
    );
  }

  // ---------- One stylist ----------
  const { data: mine } = await sb.from("staff").select("phorest_staff_id").eq("id", me.id).single();
  const pid = mine?.phorest_staff_id as string | undefined;
  const vs = await withNames(all.filter((v) => v.staffId === pid));
  const forecast = vs.reduce((a, v) => a + v.price, 0);
  const notRebooked = vs.filter((v) => !v.rebooked);

  // Month so far (from the nightly sync) against this month's goals.
  const monthStart = day.slice(0, 8) + "01";
  // December goals end with the salon's last day; someone still working after it keeps theirs through Dec 31.
  const lateShift = day > `${YEAR}-12-23` && day <= YEAR_END && !!(await closing(today).catch(() => null))?.open.has(me.id);
  const [{ data: sales }, { data: goals }, { data: ret }, upgrades, { data: satRow }, { data: lastKpi }] = await Promise.all([
    sb.from("daily_sales").select("service_net, product_net").eq("staff_id", me.id).gte("day", monthStart).lte("day", day),
    sb.from("goals").select("metric, target, starts_on, ends_on").eq("staff_id", me.id).lte("starts_on", day).gte("ends_on", lateShift ? `${YEAR}-12-23` : day).in("metric", ["service", "product"]),
    sb.from("stylist_retention").select("guests, returned").eq("staff_id", me.id).order("as_of", { ascending: false }).limit(1).maybeSingle(),
    listServices()
      .then((list) => new Set(list.filter((x) => /upgrade/i.test(x.category)).map((x) => x.name.trim().toLowerCase())))
      .catch(() => new Set<string>()),
    supabaseAdmin().from("settings").select("value").eq("key", "open_saturday").maybeSingle(),
    sb.from("monthly_kpis").select("*").eq("staff_id", me.id).order("month", { ascending: false }).limit(1).maybeSingle(),
  ]);
  const topMiss = lastKpi ? misses(lastKpi as KpiRow)[0] : undefined;
  const svc = (sales ?? []).reduce((a, r) => a + Number(r.service_net), 0);
  const prod = (sales ?? []).reduce((a, r) => a + Number(r.product_net), 0);
  const goal = (m: string) => Number(goals?.find((g) => g.metric === m)?.target ?? 0);
  const svcGoal = goal("service"), prodGoal = goal("product");
  const left = Math.max(0, svcGoal - svc - forecast);
  const period = goals?.[0] ? { starts_on: goals[0].starts_on as string, ends_on: goals[0].ends_on as string } : null;
  const focus = pickFocus({
    today: day, guests: vs, forecast, period, svc, svcGoal, prod, prodGoal,
    retention: ret && ret.guests >= 5 ? Math.round((100 * ret.returned) / ret.guests) : null,
    lastMonth: topMiss ? { key: topMiss.d.key, label: topMiss.d.label, value: topMiss.v, target: topMiss.t } : null,
    upgrades, satAnchor: /^\d{4}-\d{2}-\d{2}$/.test(satRow?.value ?? "") ? satRow!.value : null,
  });

  return (
    <>
      <Header title="Your day" sub={`${sub} · ${vs.length} ${vs.length === 1 ? "guest" : "guests"}`} />
      <main>
        {strip}
        <div className="card fc">
          <div><small>{day === today ? "Today's forecast" : "On the books"}</small><b className="big">{money(forecast)}</b></div>
          <div><small>Month so far</small><b>{money(svc)}</b></div>
          <div><small>{svcGoal ? "Left to goal" : "Month goal"}</small><b>{svcGoal ? (left === 0 ? "Hit ✓" : money(left)) : "Not set"}</b></div>
        </div>
        <div className="stats two">
          <div className="st"><small>Retail this month</small><b>{money(prod)}{prodGoal ? <span> of {money(prodGoal)}</span> : null}</b><em>as of last night&apos;s sync</em></div>
          <div className="st"><small>To rebook {day === today ? "today" : "this day"}</small><b>{notRebooked.length}</b><em>of {vs.length} guests</em></div>
        </div>
        {focus.key !== "none" || vs.length ? (
          <div className="focus">
            <div><span className="fk">{day === today ? "Today's focus:" : "Focus:"}</span> <b>{focus.title}</b></div>
            <p>{focus.why}</p>
            {focus.plan.length > 0 && <ol className="plan">{focus.plan.map((x) => <li key={x}>{x}</li>)}</ol>}
            {focus.guests.length > 0 && <div>{focus.guests.map((v) => <span className="chip" key={v.clientId}>{v.name} · {clock(v.start)}</span>)}</div>}
          </div>
        ) : null}
        <div className="label">Your guests</div>
        <div className="card">
          {vs.length ? vs.map((v) => <Appt key={v.clientId} v={v} />) : <p style={{ margin: 0 }}>No guests booked {day === today ? "today" : "this day"}.</p>}
        </div>
        <p className="note">Forecast = Phorest prices of your booked services. &quot;Left to goal&quot; counts today&apos;s forecast as if it&apos;s all paid.</p>
      </main>
    </>
  );
}
