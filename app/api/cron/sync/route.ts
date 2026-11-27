import { NextResponse, type NextRequest } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/server";
import { listAppointments, listStaff, rebookForDay, salesTotals } from "@/lib/phorest";
import { todayISO } from "@/lib/dates";

export const maxDuration = 300; // the Phorest export job can take a few minutes

const addDays = (iso: string, n: number) => new Date(Date.parse(iso) + n * 86400000).toISOString().slice(0, 10);

/** Nightly: link staff to Phorest, store per-stylist daily sales + rebook. Vercel Cron calls this. */
export async function GET(req: NextRequest) {
  if (req.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const db = supabaseAdmin();
  const today = todayISO();
  const yesterday = addDays(today, -1);

  // 1. Match team members to Phorest staff by name (Phorest may use an old last name, e.g. Jozie).
  const { data: team } = await db.from("staff").select("id, first_name, last_name, phorest_staff_id");
  const phorestStaff = await listStaff();
  for (const s of team ?? []) {
    if (s.phorest_staff_id) continue;
    const full = phorestStaff.filter((p) => p.firstName === s.first_name && p.lastName === s.last_name);
    const byFirst = phorestStaff.filter((p) => p.firstName === s.first_name);
    const hit = full.length === 1 ? full[0] : byFirst.length === 1 ? byFirst[0] : null;
    if (hit) await db.from("staff").update({ phorest_staff_id: hit.staffId }).eq("id", s.id);
  }
  const { data: linked } = await db.from("staff").select("id, phorest_staff_id").not("phorest_staff_id", "is", null);
  const idFor = new Map((linked ?? []).map((s) => [s.phorest_staff_id as string, s.id as string]));

  // 2. Sales: re-pull the last 3 days so late edits and refunds are caught.
  const totals = await salesTotals(addDays(today, -3), yesterday);
  const salesRows = totals
    .filter((t) => idFor.has(t.staffId))
    .map((t) => ({ staff_id: idFor.get(t.staffId)!, day: t.day, service_net: round(t.service), product_net: round(t.product) }));
  if (salesRows.length) await db.from("daily_sales").upsert(salesRows);

  // 3. Rebook for yesterday (same stylist only), looking ~6 months ahead in 1-month chunks.
  const todays = await listAppointments(yesterday, yesterday);
  const future = [];
  for (let m = 0; m < 6; m++) future.push(...(await listAppointments(addDays(today, m * 30), addDays(today, m * 30 + 29))));
  const rebookRows = rebookForDay(yesterday, todays, future)
    .filter((r) => idFor.has(r.staffId))
    .map((r) => ({ staff_id: idFor.get(r.staffId)!, day: yesterday, visits: r.visits, rebooked: r.rebooked }));
  if (rebookRows.length) await db.from("daily_rebook").upsert(rebookRows);

  return NextResponse.json({ ok: true, sales: salesRows.length, rebook: rebookRows.length });
}

const round = (n: number) => Math.round(n * 100) / 100;
