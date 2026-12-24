import "server-only";
// "Your year, wrapped" on Home, and closing out the year on Goals (Kimber 2026-12-24).
// Dates and names live here. The card hides itself after HIDE_AFTER, so nothing has to be deleted by hand.
import { supabaseAdmin, type Me } from "@/lib/supabase/server";
import type { KpiRow } from "@/lib/kpiView";
import { TZ, todayISO } from "@/lib/dates";

export const YEAR = "2026";
export const YEAR_END = `${YEAR}-12-31`;
export const HIDE_AFTER = "2027-01-15";
const MONTHS = Array.from({ length: 12 }, (_, i) => `${YEAR}-${String(i + 1).padStart(2, "0")}`);
const LAST_MONTH = `${YEAR}-12`;

// The salon's last day was December 23. These people still have shifts, so their numbers aren't final.
const STILL_WORKING = [{ first: "Mallery", last: "Apple" }];

const LIVE_KEY = `wrapped-live:${YEAR}`;
const DONE_PREFIX = `year-done:${YEAR}:`;
export const yearDoneKey = (staffId: string) => DONE_PREFIX + staffId;
export const wrappedLiveKey = LIVE_KEY;

// A month counted before these times has to be counted again:
// the color guest fix went in 2026-12-01, and December needs the last open day (Dec 23) in it.
const COLOR_FIX = Date.parse("2026-12-01T14:20:00Z");
const AFTER_LAST_DAY = Date.parse("2026-12-24T05:00:00Z");
const NEW_YEAR = Date.parse("2027-01-01T05:00:00Z");

export type YearRow = KpiRow & { computed_at: string };

/**
 * Who had shifts after the salon's last day. `late` = everyone on that list, so their extra days always count.
 * `open` = the ones not finished yet: until a manager marks them done, or the year ends.
 */
export async function closing(today = todayISO()): Promise<{ late: Set<string>; open: Map<string, string> }> {
  const { late, unmarked } = await lateShifts();
  return { late, open: today > YEAR_END ? new Map() : unmarked };
}

async function lateShifts() {
  const db = supabaseAdmin();
  const [{ data: people, error: e1 }, { data: marks, error: e2 }] = await Promise.all([
    db.from("staff").select("id, first_name, last_name").eq("active", true).in("last_name", STILL_WORKING.map((p) => p.last)),
    db.from("settings").select("key").like("key", `${DONE_PREFIX}%`),
  ]);
  if (e1 || e2) throw new Error("Could not check who is still working");
  const done = new Set((marks ?? []).map((m) => m.key as string));
  const on = (people ?? []).filter((p) => STILL_WORKING.some((w) => w.first === p.first_name && w.last === p.last_name));
  return {
    late: new Set(on.map((p) => p.id as string)),
    unmarked: new Map(on.filter((p) => !done.has(yearDoneKey(p.id))).map((p) => [p.id as string, p.first_name as string])),
  };
}

export type YearStatus = { rows: YearRow[]; missing: string[]; live: boolean };

/** Every month of the year for the whole team, which months still need counting, and whether it's shared. */
export async function yearStatus(): Promise<YearStatus> {
  const db = supabaseAdmin();
  const [{ data, error }, { data: live, error: e2 }] = await Promise.all([
    db.from("monthly_kpis").select("*").gte("month", `${YEAR}-01-01`).lte("month", `${YEAR}-12-01`).order("month"),
    db.from("settings").select("key").eq("key", LIVE_KEY).maybeSingle(),
  ]);
  if (error || e2) throw new Error("Could not load the year");
  const rows = (data ?? []) as YearRow[];
  const fresh = (m: string) => {
    const times = rows.filter((r) => r.month.startsWith(m)).map((r) => Date.parse(r.computed_at));
    return times.length > 0 && Math.max(...times) >= (m === LAST_MONTH ? AFTER_LAST_DAY : COLOR_FIX);
  };
  return { rows, missing: MONTHS.filter((m) => !fresh(m)), live: !!live };
}

export type Slide = { k: string; big: string; line: string; sub?: string };
export type Wrapped =
  | { kind: "waiting"; months: number }                          // manager only: 2026 isn't loaded yet
  | { kind: "locked" }                                           // still working
  | { kind: "ready"; slides: Slide[]; through: string; live: boolean;
      salon?: { slides: Slide[]; people: Person[] } };         // managers only

const n = (x: number) => Math.round(x).toLocaleString("en-US");
const money = (x: number) => "$" + n(x);
const plural = (x: number, one: string, many = one + "s") => (x === 1 ? one : many);
const monthName = (m: string) => new Date(`${m.slice(0, 7)}-15T12:00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", month: "long" });
const sum = (rows: YearRow[], f: (r: YearRow) => number) => rows.reduce((a, r) => a + Number(f(r)), 0);
const sales = (r: YearRow) => Number(r.service_net) + Number(r.product_net);

/** The month with the highest total, or null when there aren't two months to compare. */
function best(rows: YearRow[], f: (r: YearRow) => number): { month: string; total: number } | null {
  const by = new Map<string, number>();
  for (const r of rows) if (f(r) > 0) by.set(r.month, (by.get(r.month) ?? 0) + Number(f(r)));
  if (by.size < 2) return null;
  const [month, total] = [...by.entries()].sort((a, b) => b[1] - a[1])[0];
  return { month, total };
}

/** One person's own year. Only things to be proud of: a zero is left out, and nobody is compared to anyone. */
export function mySlides(rows: YearRow[]): Slide[] {
  const visits = sum(rows, (r) => r.visits);
  if (!visits) return [];
  const service = sum(rows, (r) => r.service_net), retail = sum(rows, (r) => r.product_net);
  const color = sum(rows, (r) => r.color_guests), treatments = sum(rows, (r) => r.treatments), prebooked = sum(rows, (r) => r.prebooked);
  const top = best(rows, sales);
  const firstMonth = rows.filter((r) => r.visits > 0).map((r) => r.month).sort()[0];
  const out: Slide[] = [{
    k: "In your chair", big: n(visits), line: `guest ${plural(visits, "visit")} this year`,
    sub: firstMonth > `${YEAR}-01-01` ? `Counting from ${monthName(firstMonth)}.` : undefined,
  }];
  if (service + retail > 0) out.push({ k: "What you built", big: money(Math.round(service) + Math.round(retail)), line: "in total sales", sub: `${money(service)} in services and ${money(retail)} in retail` });
  if (top) out.push({ k: "Your biggest month", big: monthName(top.month), line: `${money(top.total)} in sales` });
  if (color) out.push({ k: "Color", big: n(color), line: `color ${plural(color, "visit")}` });
  if (treatments) out.push({ k: "Upgrades", big: n(treatments), line: `${plural(treatments, "upgrade")} added`, sub: "Glosses, treatments, scalp facials and waxing" });
  if (prebooked) out.push({ k: "They'll be back", big: n(prebooked), line: `${plural(prebooked, "visit")} ended with the next one booked with you` });
  return out;
}

/** The whole salon. Sales are for managers only; the front desk sees guests, not dollars. */
export function teamSlides(rows: YearRow[], forManager: boolean): Slide[] {
  const visits = sum(rows, (r) => r.visits);
  if (!visits) return [];
  const color = sum(rows, (r) => r.color_guests), treatments = sum(rows, (r) => r.treatments), prebooked = sum(rows, (r) => r.prebooked);
  const busy = best(rows, (r) => r.visits), top = best(rows, sales);
  const out: Slide[] = [{ k: "The whole team", big: n(visits), line: `guest ${plural(visits, "visit")} at Tone`, sub: "Counted per stylist, for everyone on the team today" }];
  if (forManager) {
    const service = sum(rows, (r) => r.service_net), retail = sum(rows, (r) => r.product_net);
    out.push({ k: "Team sales", big: money(Math.round(service) + Math.round(retail)), line: "in total sales", sub: `${money(service)} in services and ${money(retail)} in retail` });
    if (top) out.push({ k: "Biggest sales month", big: monthName(top.month), line: `${money(top.total)} in sales` });
  }
  if (busy) out.push({ k: "Busiest month", big: monthName(busy.month), line: `${n(busy.total)} guest visits` });
  if (color) out.push({ k: "Color", big: n(color), line: `color ${plural(color, "visit")}` });
  if (forManager && treatments) out.push({ k: "Upgrades", big: n(treatments), line: `${plural(treatments, "upgrade")} added`, sub: "Glosses, treatments, scalp facials and waxing" });
  if (prebooked) out.push({ k: "They'll be back", big: n(prebooked), line: `${plural(prebooked, "visit")} ended with the next one booked`, sub: forManager ? `${Math.round((100 * prebooked) / visits)}% of all visits` : undefined });
  return out;
}

export type Person = { id: string; name: string; total: string; open: boolean; facts: [string, string][] };

/** Managers only: every stylist's year, by name. Not ranked. */
async function everyone(rows: YearRow[], open: Map<string, string>): Promise<Person[]> {
  const { data, error } = await supabaseAdmin().from("staff").select("id, first_name").order("first_name");
  if (error) throw new Error("Could not load the team");
  return (data ?? []).flatMap((p) => {
    const mine = rows.filter((r) => r.staff_id === p.id);
    const visits = sum(mine, (r) => r.visits);
    if (!visits) return [];
    const service = Math.round(sum(mine, (r) => r.service_net)), retail = Math.round(sum(mine, (r) => r.product_net));
    const top = best(mine, sales);
    const first = mine.filter((r) => r.visits > 0).map((r) => r.month).sort()[0];
    const facts: [string, string][] = [
      ["Guest visits", n(visits)], ["Services", money(service)], ["Retail", money(retail)],
      ["Average per visit", money((service + retail) / visits)],
      ["Color visits", n(sum(mine, (r) => r.color_guests))], ["Upgrades added", n(sum(mine, (r) => r.treatments))],
      ["Left with next visit booked", `${Math.round((100 * sum(mine, (r) => r.prebooked)) / visits)}%`],
    ];
    if (top) facts.push(["Biggest month", `${monthName(top.month)}, ${money(top.total)}`]);
    if (first > `${YEAR}-01-01`) facts.push(["Counting from", monthName(first)]);
    return [{ id: p.id as string, name: p.first_name as string, total: money(service + retail), open: open.has(p.id), facts }];
  });
}

/** What this person sees on Home, or null for nothing. Until a manager shares it, only managers see theirs. */
export async function wrappedFor(me: Me, today = todayISO()): Promise<Wrapped | null> {
  if (today > HIDE_AFTER) return null;
  const isManager = me.role === "manager";
  const { rows, missing, live } = await yearStatus();
  if (!isManager && !live) return null;
  if (missing.length) return isManager ? { kind: "waiting", months: missing.length } : null;

  const mine = rows.filter((r) => r.staff_id === me.id);
  const december = rows.filter((r) => r.month.startsWith(LAST_MONTH));
  const counted = (rs: YearRow[]) => Math.max(0, ...rs.map((r) => Date.parse(r.computed_at)));
  // Someone still working opens up when they're marked done, or once December is counted again on January 1.
  const { unmarked } = await lateShifts();
  if (unmarked.has(me.id) && counted(december) < NEW_YEAR) return { kind: "locked" };

  const slides = me.role === "support" ? teamSlides(rows, false) : mySlides(mine);
  const salon = isManager ? { slides: teamSlides(rows, true), people: await everyone(rows, unmarked) } : undefined;
  if (!slides.length && !salon) return null;
  const at = Math.min(counted(december), NEW_YEAR - 1);
  const through = new Intl.DateTimeFormat("en-US", { timeZone: TZ, month: "long", day: "numeric" }).format(new Date(at));
  return { kind: "ready", slides, through, live, salon };
}
