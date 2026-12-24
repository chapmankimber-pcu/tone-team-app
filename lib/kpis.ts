import "server-only";
// Monthly KPI scorecard (Kimber 2026-11-30). Runs on the 1st for the month before.
// Phorest's Staff Performance report is not in the API, so these are Tone's own counts from
// appointments, sales export, guest first-visit dates and the work schedule.
import { supabaseAdmin } from "@/lib/supabase/server";
import { clientFirstVisit, listAppointments, retentionByStylist, listServices, salesTotals, scheduledMinutes, type Appointment } from "@/lib/phorest";
import { COLOR_CATEGORY, isColor, isUpgrade } from "@/lib/upgrades";
import { TZ, todayISO } from "@/lib/dates";

const addDays = (iso: string, n: number) => new Date(Date.parse(iso) + n * 864e5).toISOString().slice(0, 10);
const mins = (t: string) => { const m = t?.match(/(\d{1,2}):(\d{2})/); return m ? Number(m[1]) * 60 + Number(m[2]) : 0; };
const localDay = (iso: string) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date(iso));
const live = (a: Appointment) => a.activationState !== "CANCELED" && !a.deleted && !!a.clientId;

export function lastDayOf(month: string) { // month = YYYY-MM
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
}
export function previousMonth(today: string) {
  const [y, m] = today.split("-").map(Number);
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
}

export type Kpi = {
  staff_id: string; month: string; visits: number; color_guests: number; treatments: number; treatment_visits: number;
  prebooked: number; new_guests: number; retention: number | null; service_net: number; product_net: number;
  booked_minutes: number; scheduled_minutes: number | null;
};

export async function computeMonth(month: string) {
  const db = supabaseAdmin();
  const from = `${month}-01`, to = lastDayOf(month);
  // A month that isn't over counts only through today: visits still on the books haven't happened yet.
  const today = todayISO();
  const monthOver = to < today;
  const thru = monthOver ? to : today;
  const { data: linked } = await db.from("staff").select("id, phorest_staff_id").not("phorest_staff_id", "is", null);
  const idFor = new Map((linked ?? []).map((s) => [s.phorest_staff_id as string, s.id as string]));

  // Sales export runs alongside everything else (it is the slow part).
  const salesP = salesTotals(from, to);
  const [appts, services, sched] = await Promise.all([
    listAppointments(from, to),
    listServices(),
    scheduledMinutes(from, thru).catch((e) => ({ minutes: new Map<string, number>(), sample: `error ${String(e).slice(0, 60)}` })),
  ]);
  // Bookings after the month, for prebooks (next visit up to ~6 months out).
  const later: Appointment[] = [];
  for (let k = 0; k < 6; k++) later.push(...(await listAppointments(addDays(to, 1 + k * 30), addDays(to, 30 + k * 30))));

  const catOf = new Map(services.map((s) => [s.name.trim().toLowerCase(), s.category]));
  const upgradeSet = new Set(services.filter((s) => /upgrade/i.test(s.category)).map((s) => s.name.trim().toLowerCase()));
  const inMonth = appts.filter(live).filter((a) => a.appointmentDate >= from && a.appointmentDate <= to);
  const month_ = inMonth.filter((a) => a.appointmentDate <= thru);
  const future = [...inMonth, ...later.filter(live)];

  type V = { staffId: string; clientId: string; day: string; services: string[] };
  const visits = new Map<string, V>();
  const rows = new Map<string, Kpi>();
  const row = (pid: string) => {
    let r = rows.get(pid);
    if (!r) {
      r = { staff_id: idFor.get(pid)!, month: from, visits: 0, color_guests: 0, treatments: 0, treatment_visits: 0, prebooked: 0, new_guests: 0,
        retention: null, service_net: 0, product_net: 0, booked_minutes: 0, scheduled_minutes: sched.minutes.has(pid) ? sched.minutes.get(pid)! : null };
      rows.set(pid, r);
    }
    return r;
  };
  for (const a of month_) {
    if (!idFor.has(a.staffId)) continue;
    const k = `${a.staffId}|${a.clientId}|${a.appointmentDate}`;
    const v = visits.get(k) ?? { staffId: a.staffId, clientId: a.clientId, day: a.appointmentDate, services: [] };
    if (a.serviceName) v.services.push(a.serviceName);
    visits.set(k, v);
    const r = row(a.staffId);
    r.booked_minutes += Math.max(0, mins(a.endTime) - mins(a.startTime));
    if (a.serviceName && isUpgrade(a.serviceName, upgradeSet)) r.treatments++;
  }
  for (const v of visits.values()) {
    const r = row(v.staffId);
    r.visits++;
    if (v.services.some((s) => isColor(s, catOf.get(s.trim().toLowerCase())))) r.color_guests++;
    if (v.services.some((s) => isUpgrade(s, upgradeSet))) r.treatment_visits++;
    // Prebooked: a later visit with the same stylist that was booked on or before this visit day.
    if (future.some((f) => f.staffId === v.staffId && f.clientId === v.clientId && f.appointmentDate > v.day && (!f.createdAt || localDay(f.createdAt) <= v.day))) r.prebooked++;
  }

  // New guests: Phorest first visit falls in this month. Credit the stylist of their first visit this month.
  const firstSeen = new Map<string, V>();
  for (const v of [...visits.values()].sort((a, b) => a.day.localeCompare(b.day))) if (!firstSeen.has(v.clientId)) firstSeen.set(v.clientId, v);
  const ids = [...firstSeen.keys()];
  let lookupErrors = 0, withFirstVisit = 0;
  for (let i = 0; i < ids.length; i += 8) {
    const got = await Promise.all(ids.slice(i, i + 8).map((c) => clientFirstVisit(c)));
    got.forEach((fv, j) => {
      if (fv === "error") { lookupErrors++; return; }
      if (fv) withFirstVisit++;
      if (fv && fv >= from && fv <= to) row(firstSeen.get(ids[i + j])!.staffId).new_guests++;
    });
  }

  // Retention, counted once a month (Kimber 2026-11-30) as of the 1st after this month:
  // guests first seen 180-91 days before, did they come back to the same stylist within 90 days?
  // Left alone until the month is over, so nobody's number is counted before their 90 days are up.
  const asOf = addDays(to, 1), wStart = addDays(asOf, -180), wEnd = addDays(asOf, -91);
  const past: Appointment[] = [];
  for (let k = 0; monthOver && k < 6; k++) {
    const a = addDays(wStart, k * 30), b = addDays(wStart, k * 30 + 29);
    past.push(...(await listAppointments(a, b < to ? b : to)));
  }
  const retMap = retentionByStylist(past, wStart, wEnd);
  const retRows = [...retMap.entries()].filter(([pid]) => idFor.has(pid))
    .map(([pid, r]) => ({ staff_id: idFor.get(pid)!, as_of: asOf, window_start: wStart, window_end: wEnd, guests: r.guests, returned: r.returned }));
  if (retRows.length) await db.from("stylist_retention").upsert(retRows);
  const ret = retRows;
  const sales = await salesP;
  for (const s of sales) {
    if (!idFor.has(s.staffId)) continue;
    const r = row(s.staffId);
    r.service_net += s.service; r.product_net += s.product;
  }
  const out = [...rows.values()].map((r) => {
    const rr = (ret ?? []).find((x) => x.staff_id === r.staff_id);
    return { ...r, retention: rr && rr.guests >= 5 ? Math.round((100 * rr.returned) / rr.guests) : null,
      service_net: Math.round(r.service_net * 100) / 100, product_net: Math.round(r.product_net * 100) / 100, computed_at: new Date().toISOString() };
  });
  if (out.length) {
    const { error } = await db.from("monthly_kpis").upsert(out);
    if (error) throw new Error(`save failed: ${error.message}`);
  }
  // Checks (counts only, no guest data) so the numbers can be trusted.
  return { month, stylists: out.length, visits: visits.size, guests: ids.length, withFirstVisit, lookupErrors,
    scheduled: sched.minutes.size, scheduleSample: sched.sample, upgradeServices: upgradeSet.size,
    colorCategories: [...new Set(services.map((s) => s.category).filter((c) => COLOR_CATEGORY.test(c)))].join("/"),
    allCategories: [...new Set(services.map((s) => s.category))].join("/"),
    colorServices: services.filter((s) => isColor(s.name, s.category)).length };
}

/** Logs the run in sync_runs (step "kpis") so managers can see what happened. */
export async function runKpis(month: string) {
  const db = supabaseAdmin();
  const { data: run } = await db.from("sync_runs").insert({ step: `kpis ${month}` }).select("id").single();
  try {
    const r = await computeMonth(month);
    if (run) await db.from("sync_runs").update({ ok: true, finished_at: new Date().toISOString(), detail: JSON.stringify(r) }).eq("id", run.id);
    return { ok: true as const, ...r };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (run) await db.from("sync_runs").update({ ok: false, finished_at: new Date().toISOString(), detail: msg }).eq("id", run.id);
    return { ok: false as const, error: msg };
  }
}
