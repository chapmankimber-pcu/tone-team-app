import "server-only";
import { supabaseAdmin } from "@/lib/supabase/server";
import { clientName, lastClientStatus, productShape, retentionByStylist, listAppointments, listStaff, rebookForDay, salesTotals } from "@/lib/phorest";
import { todayISO } from "@/lib/dates";
import { upcomingEvents } from "@/lib/calendar";

const addDays = (iso: string, n: number) => new Date(Date.parse(iso) + n * 86400000).toISOString().slice(0, 10);

export type SyncResult = { ok: true; retention: number; calendar: string; shape: string; products: string; nameWorks: boolean | string | null; phorestStaff: number; linked: number; sales: number; rebook: number } | { ok: false; step: string; error: string };

/** Pull from Phorest and store totals. Every run is logged in sync_runs. */
export async function runSync(days = 3): Promise<SyncResult> {
  const db = supabaseAdmin();
  const { data: run } = await db.from("sync_runs").insert({ step: "start" }).select("id").single();
  let step = "start";
  const mark = async (s: string) => {
    step = s;
    if (run) await db.from("sync_runs").update({ step: s }).eq("id", run.id);
  };
  try {
    const result = await sync(db, mark, days);
    if (run) await db.from("sync_runs").update({ ok: true, finished_at: new Date().toISOString(), detail: JSON.stringify(result) }).eq("id", run.id);
    return { ok: true, ...result };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error(`sync failed at ${step}: ${msg}`);
    if (run) await db.from("sync_runs").update({ ok: false, finished_at: new Date().toISOString(), detail: msg }).eq("id", run.id);
    return { ok: false, step, error: msg };
  }
}

const norm = (x: string | null | undefined) => (x ?? "").trim().toLowerCase();

async function sync(db: ReturnType<typeof supabaseAdmin>, mark: (s: string) => Promise<void>, days: number) {
  const today = todayISO();
  const yesterday = addDays(today, -1);

  // 1. Match team members to Phorest staff by name (Phorest may use an old last name, e.g. Jozie).
  await mark("link staff");
  const { data: team } = await db.from("staff").select("id, first_name, last_name, phorest_staff_id");
  const phorestStaff = await listStaff();
  for (const s of team ?? []) {
    if (s.phorest_staff_id) continue;
    const full = phorestStaff.filter((p) => norm(p.firstName) === norm(s.first_name) && norm(p.lastName) === norm(s.last_name));
    const byFirst = phorestStaff.filter((p) => norm(p.firstName) === norm(s.first_name));
    const hit = full.length === 1 ? full[0] : byFirst.length === 1 ? byFirst[0] : null;
    if (hit) await db.from("staff").update({ phorest_staff_id: hit.staffId }).eq("id", s.id);
  }
  const { data: linked } = await db.from("staff").select("id, phorest_staff_id").not("phorest_staff_id", "is", null);
  const idFor = new Map((linked ?? []).map((s) => [s.phorest_staff_id as string, s.id as string]));

  // 2. Sales: re-pull the last few days (3 by default) so late edits and refunds are caught.
  await mark("sales");
  const totals = await salesTotals(addDays(today, -days), yesterday);
  const salesRows = totals
    .filter((t) => idFor.has(t.staffId))
    .map((t) => ({ staff_id: idFor.get(t.staffId)!, day: t.day, service_net: round(t.service), product_net: round(t.product) }));
  if (salesRows.length) await db.from("daily_sales").upsert(salesRows);

  await mark("rebook");
  // 3. Rebook for yesterday (same stylist only), looking ~6 months ahead in 1-month chunks.
  const todays = await listAppointments(yesterday, yesterday);
  const future = [];
  for (let m = 0; m < 6; m++) future.push(...(await listAppointments(addDays(today, m * 30), addDays(today, m * 30 + 29))));
  const rebookRows = rebookForDay(yesterday, todays, future)
    .filter((r) => idFor.has(r.staffId))
    .map((r) => ({ staff_id: idFor.get(r.staffId)!, day: yesterday, visits: r.visits, rebooked: r.rebooked }));
  if (rebookRows.length) await db.from("daily_rebook").upsert(rebookRows);

  // 4. Guest retention: guests first seen 180-91 days ago, did they return to the same stylist within 90 days?
  await mark("retention");
  const wStart = addDays(today, -180), wEnd = addDays(today, -91);
  const past = [];
  for (let m = 0; m < 6; m++) {
    const from = addDays(wStart, m * 30), to = addDays(wStart, m * 30 + 29);
    past.push(...(await listAppointments(from, to < yesterday ? to : yesterday)));
  }
  const ret = retentionByStylist(past, wStart, wEnd);
  const retRows = [...ret.entries()]
    .filter(([pid]) => idFor.has(pid))
    .map(([pid, r]) => ({ staff_id: idFor.get(pid)!, as_of: today, window_start: wStart, window_end: wEnd, guests: r.guests, returned: r.returned }));
  if (retRows.length) await db.from("stylist_retention").upsert(retRows);

  // Field-name check (keys only, never values) so page code can be verified against real data.
  const sample = future.find((a) => a.clientId);
  const shape = sample ? Object.keys(sample).sort().join(",") : "none";
  const nameWorks = sample ? ((await clientName(sample.clientId)) !== "Guest" ? true : `status ${lastClientStatus}`) : null;

  const products = await productShape().catch((e) => String(e));
  const { data: calSetting } = await db.from("settings").select("value").eq("key", "team_calendar_url").maybeSingle();
  const calendar = calSetting?.value ? await upcomingEvents(calSetting.value, 50).then((e) => `${e.length} upcoming`).catch((e) => String(e)) : "not set";
  return { retention: retRows.length, calendar, shape, products, nameWorks, phorestStaff: phorestStaff.length, linked: idFor.size, sales: salesRows.length, rebook: rebookRows.length };
}

const round = (n: number) => Math.round(n * 100) / 100;

/**
 * Loads older sales one month at a time, back to Jan 1 of this year, so yearly numbers
 * (like the 1% education allowance) are complete. Remembers how far it got in settings.
 * Returns where it stands, or null when there's nothing left to load.
 */
export async function backfillSalesMonth(): Promise<{ from: string; to: string; rows: number } | null> {
  const db = supabaseAdmin();
  const today = todayISO();
  const jan1 = `${today.slice(0, 4)}-01-01`;
  const { data: mark } = await db.from("settings").select("value").eq("key", "sales_backfill_from").maybeSingle();
  let earliest = mark?.value;
  if (!earliest) {
    const { data: first } = await db.from("daily_sales").select("day").order("day").limit(1).maybeSingle();
    earliest = first?.day ?? today;
  }
  if (earliest! <= jan1) return null;
  const to = addDays(earliest!, -1);
  const from = addDays(to, -30) < jan1 ? jan1 : addDays(to, -30);
  const { data: linked } = await db.from("staff").select("id, phorest_staff_id").not("phorest_staff_id", "is", null);
  const idFor = new Map((linked ?? []).map((s) => [s.phorest_staff_id as string, s.id as string]));
  const rows = (await salesTotals(from, to))
    .filter((t) => idFor.has(t.staffId))
    .map((t) => ({ staff_id: idFor.get(t.staffId)!, day: t.day, service_net: round(t.service), product_net: round(t.product) }));
  if (rows.length) await db.from("daily_sales").upsert(rows);
  await db.from("settings").upsert({ key: "sales_backfill_from", value: from });
  return { from, to, rows: rows.length };
}
