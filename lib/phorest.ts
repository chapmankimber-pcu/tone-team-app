// Server-only Phorest client. Credentials come from environment variables
// (set in Vercel), never from code. Tone is a US account: use platform-us.
import "server-only";

const BASE = "https://platform-us.phorest.com/third-party-api-server/api";

function env(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing env var ${name}`);
  return v.trim();
}

function headers(): HeadersInit {
  const auth = Buffer.from(`${env("PHOREST_USERNAME")}:${env("PHOREST_PASSWORD")}`).toString("base64");
  return { Authorization: `Basic ${auth}`, Accept: "application/json", "Content-Type": "application/json" };
}

// Tone's business and branch ids are identifiers, not secrets.
const BUSINESS_ID = "1udkU2jfYMLC17AWWOAD3g";
const BRANCH_ID = "KRJvjV5e-IrfOT00XBvHlw";

function branchUrl(path: string): string {
  return `${BASE}/business/${BUSINESS_ID}/branch/${BRANCH_ID}${path}`;
}

/** `cacheSeconds` lets pages reuse a recent answer instead of calling Phorest on every view. */
async function phorest<T>(path: string, init?: RequestInit, cacheSeconds?: number): Promise<T> {
  const res = await fetch(branchUrl(path), {
    ...init,
    headers: headers(),
    ...(cacheSeconds ? { next: { revalidate: cacheSeconds } } : { cache: "no-store" as const }),
  });
  if (res.status === 401) {
    // Shape only, never the values: helps spot a mistyped secret.
    const u = env("PHOREST_USERNAME"), p = env("PHOREST_PASSWORD");
    throw new Error(`Phorest ${path} -> 401 (username ${u.length} chars, starts "global/": ${u.startsWith("global/")}; password ${p.length} chars)`);
  }
  if (!res.ok) throw new Error(`Phorest ${init?.method ?? "GET"} ${path} -> ${res.status}`);
  return res.json() as Promise<T>;
}

export type PhorestStaff = { staffId: string; firstName: string; lastName: string };

export async function listStaff(): Promise<PhorestStaff[]> {
  const out: PhorestStaff[] = [];
  for (let page = 0; ; page++) {
    const r = await phorest<{ _embedded?: { staffs?: PhorestStaff[] }; page: { totalPages: number } }>(`/staff?size=100&page=${page}`);
    out.push(...(r._embedded?.staffs ?? []));
    if (page + 1 >= r.page.totalPages) break;
  }
  return out;
}

export type Appointment = {
  appointmentId: string;
  appointmentDate: string; // YYYY-MM-DD
  startTime: string;
  endTime: string;
  staffId: string;
  clientId: string;
  serviceName?: string;
  price?: number;
  state: string; // BOOKED / CHECKED_IN / PAID
  activationState?: string; // ACTIVE / CANCELED
  deleted?: boolean;
  createdAt?: string; // ISO time the booking was made
};

/** Appointments between two dates (Phorest allows at most ~1 month per call). */
export async function listAppointments(from: string, to: string): Promise<Appointment[]> {
  const out: Appointment[] = [];
  for (let page = 0; ; page++) {
    const r = await phorest<{ _embedded?: { appointments?: Appointment[] }; page: { totalPages: number } }>(
      `/appointment?from_date=${from}&to_date=${to}&size=200&page=${page}`,
    );
    out.push(...(r._embedded?.appointments ?? []));
    if (page + 1 >= r.page.totalPages) break;
  }
  return out;
}

/**
 * Sales come from the TRANSACTIONS_CSV export job (there is no sales GET endpoint).
 * The CSV includes guest PII, so we parse it in memory and keep only per-staff
 * daily totals. Nothing else from the file is stored or logged.
 */
export async function salesTotals(from: string, to: string) {
  const job = await phorest<{ jobId: string }>("/csvexportjob", {
    method: "POST",
    body: JSON.stringify({ jobType: "TRANSACTIONS_CSV", startFilter: from, finishFilter: to }),
  });
  let url: string | undefined;
  for (let i = 0; i < 40; i++) {
    // Phorest sometimes answers a status check with a 5xx; wait and ask again instead of failing.
    let j: { jobStatus: string; tempCsvExternalUrl?: string; failureReason?: string };
    try {
      j = await phorest(`/csvexportjob/${job.jobId}`);
    } catch (e) {
      if (/-> 5\d\d$/.test(String(e instanceof Error ? e.message : e))) { await new Promise((r) => setTimeout(r, 5000)); continue; }
      throw e;
    }
    if (j.jobStatus === "DONE") { url = j.tempCsvExternalUrl; break; }
    if (j.jobStatus === "FAILED") throw new Error(`Phorest export failed: ${j.failureReason ?? "unknown"}`);
    await new Promise((r) => setTimeout(r, 5000));
  }
  if (!url) throw new Error("Phorest export timed out");
  const csv = await (await fetch(url, { cache: "no-store" })).text();
  const rows = parseCsv(csv);
  const head = rows[0];
  const col = (n: string) => {
    const i = head.indexOf(n);
    if (i < 0) throw new Error(`CSV column missing: ${n}`);
    return i;
  };
  const [cStaff, cDay, cType, cNet] = [col("staff_id"), col("purchased_date"), col("item_type"), col("net_total_amount")];
  // Net excluding tax, all rows (voids included) - this matched Phorest exactly for Nov 1-7 2026.
  const totals = new Map<string, { staffId: string; day: string; service: number; product: number }>();
  for (const r of rows.slice(1)) {
    if (r.length <= cNet || !r[cStaff]) continue;
    const key = `${r[cStaff]}|${r[cDay]}`;
    const t = totals.get(key) ?? { staffId: r[cStaff], day: r[cDay], service: 0, product: 0 };
    const amt = Number(r[cNet]) || 0;
    if (r[cType] === "SERVICE") t.service += amt;
    else if (r[cType] === "PRODUCT") t.product += amt;
    totals.set(key, t);
  }
  return [...totals.values()];
}

function parseCsv(t: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], f = "", q = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) {
      if (c === '"') { if (t[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c;
    } else if (c === '"') q = true;
    else if (c === ",") { row.push(f); f = ""; }
    else if (c === "\n") { row.push(f); rows.push(row); row = []; f = ""; }
    else if (c !== "\r") f += c;
  }
  if (f || row.length) { row.push(f); rows.push(row); }
  return rows;
}

/**
 * Rebook for one day: a guest visit counts as rebooked if, by the end of that day,
 * the guest has a future (non-canceled) appointment with the SAME stylist.
 * `future` should cover the next ~6 months of appointments.
 */
export function rebookForDay(day: string, todays: Appointment[], future: Appointment[]) {
  const live = (a: Appointment) => a.activationState !== "CANCELED" && !a.deleted;
  const visits = new Map<string, Set<string>>(); // staffId -> clientIds seen today
  for (const a of todays) {
    if (!live(a) || a.appointmentDate !== day || !a.clientId) continue;
    if (!visits.has(a.staffId)) visits.set(a.staffId, new Set());
    visits.get(a.staffId)!.add(a.clientId);
  }
  const booked = new Set(future.filter((a) => live(a) && a.appointmentDate > day).map((a) => `${a.staffId}|${a.clientId}`));
  return [...visits.entries()].map(([staffId, clients]) => ({
    staffId,
    visits: clients.size,
    rebooked: [...clients].filter((c) => booked.has(`${staffId}|${c}`)).length,
  }));
}

// ---------- Live reads for pages (cached briefly, nothing stored) ----------

export type Service = { name: string; category: string; price: number; minutes: number };

export async function listServices(): Promise<Service[]> {
  type Raw = { name: string; categoryName?: string; price?: number; duration?: number; archived?: boolean };
  const r = await phorest<{ _embedded?: { services?: Raw[] } }>("/service?size=200", undefined, 3600);
  return (r._embedded?.services ?? [])
    .filter((s) => !s.archived && s.categoryName !== "INTERNAL USE ONLY")
    .map((s) => ({ name: s.name, category: (s.categoryName ?? "Other").trim(), price: s.price ?? 0, minutes: s.duration ?? 0 }));
}

export type Product = { name: string; brand: string; category: string; price: number; stock: number | null; low: boolean };

export async function listProducts(): Promise<Product[]> {
  type Raw = { name: string; brandName?: string; categoryName?: string; price?: number; archived?: boolean; quantityInStock?: number; minQuantity?: number };
  // 15-minute cache so stock counts stay fairly fresh.
  const r = await phorest<{ _embedded?: { products?: Raw[] } }>("/product?size=200", undefined, 900);
  return (r._embedded?.products ?? [])
    .filter((p) => !p.archived)
    .map((p) => ({ name: p.name, brand: (p.brandName ?? "").trim(), category: (p.categoryName ?? "Other").trim(), price: p.price ?? 0,
      stock: typeof p.quantityInStock === "number" ? p.quantityInStock : null,
      low: typeof p.quantityInStock === "number" && (p.minQuantity ?? 0) > 0 && p.quantityInStock > 0 && p.quantityInStock <= (p.minQuantity ?? 0),
    }));
}

/** Appointments for a date range, cached 2 minutes so the Today tab stays quick. */
export async function appointmentsCached(from: string, to: string): Promise<Appointment[]> {
  const out: Appointment[] = [];
  for (let page = 0; ; page++) {
    const r = await phorest<{ _embedded?: { appointments?: Appointment[] }; page: { totalPages: number } }>(
      `/appointment?from_date=${from}&to_date=${to}&size=200&page=${page}`, undefined, 120,
    );
    out.push(...(r._embedded?.appointments ?? []));
    if (page + 1 >= r.page.totalPages) break;
  }
  return out;
}

/** Guest lookup status from the last call, for the sync's field check (no guest data). */
export let lastClientStatus = 0;

/** Guest name for the Today tab. Shown on screen only, never stored. Clients live at the business level. */
export async function clientName(clientId: string): Promise<string> {
  try {
    const res = await fetch(`${BASE}/business/${BUSINESS_ID}/client/${clientId}`, { headers: headers(), next: { revalidate: 3600 } });
    lastClientStatus = res.status;
    if (!res.ok) return "Guest";
    const c = (await res.json()) as { firstName?: string; lastName?: string };
    return [c.firstName, c.lastName].filter(Boolean).join(" ").trim() || "Guest";
  } catch {
    return "Guest";
  }
}

/** Field names of one product record (keys only), for the sync's field check. */
export async function productShape(): Promise<string> {
  const r = await phorest<{ _embedded?: { products?: Record<string, unknown>[] } }>("/product?size=1");
  const p = r._embedded?.products?.[0];
  return p ? Object.entries(p).map(([k, v]) => `${k}:${Array.isArray(v) ? "array" : typeof v}`).sort().join(",") : "none";
}

/**
 * Guest retention per stylist (Tone's rule, Kimber 2026-11-27): a guest is retained if they
 * come back to the SAME stylist within 90 days of a visit. Each guest counts once, using their
 * first visit in the window. The window ends 90 days ago so every guest had a full 90 days.
 */
export function retentionByStylist(appts: Appointment[], windowStart: string, windowEnd: string) {
  const live = appts.filter((a) => a.activationState !== "CANCELED" && !a.deleted && a.clientId);
  const byPair = new Map<string, string[]>(); // staff|client -> visit dates
  for (const a of live) {
    const k = `${a.staffId}|${a.clientId}`;
    byPair.set(k, [...(byPair.get(k) ?? []), a.appointmentDate]);
  }
  const plus90 = (d: string) => new Date(Date.parse(d) + 90 * 86400000).toISOString().slice(0, 10);
  const out = new Map<string, { guests: number; returned: number }>();
  for (const [k, dates] of byPair) {
    const days = [...new Set(dates)].sort();
    const first = days.find((d) => d >= windowStart && d <= windowEnd);
    if (!first) continue;
    const staffId = k.split("|")[0];
    const r = out.get(staffId) ?? { guests: 0, returned: 0 };
    r.guests++;
    if (days.some((d) => d > first && d <= plus90(first))) r.returned++;
    out.set(staffId, r);
  }
  return out;
}

// ---------- Monthly KPI helpers ----------

/** Phorest "first visit" date for a guest (YYYY-MM-DD), or null. Read only, nothing stored but the date check. */
export async function clientFirstVisit(clientId: string): Promise<string | null | "error"> {
  try {
    const res = await fetch(`${BASE}/business/${BUSINESS_ID}/client/${clientId}`, { headers: headers(), cache: "no-store" });
    if (!res.ok) return "error";
    const c = (await res.json()) as { firstVisit?: string | null };
    return c.firstVisit ? String(c.firstVisit).slice(0, 10) : null;
  } catch {
    return "error";
  }
}

type LocalTimeJson = string | { hourOfDay?: number; minuteOfHour?: number; millisOfDay?: number } | null | undefined;
const ltMins = (t: LocalTimeJson): number | null => {
  if (!t) return null;
  if (typeof t === "string") { const m = t.match(/(\d{1,2}):(\d{2})/); return m ? Number(m[1]) * 60 + Number(m[2]) : null; }
  if (typeof t.millisOfDay === "number") return Math.round(t.millisOfDay / 60000);
  if (typeof t.hourOfDay === "number") return t.hourOfDay * 60 + (t.minuteOfHour ?? 0);
  return null;
};

/** Scheduled working minutes per Phorest staff id from the work timetable (WORKING slots minus time off). */
export async function scheduledMinutes(from: string, to: string): Promise<{ minutes: Map<string, number>; sample: string }> {
  type Slot = { type?: string; date?: string; startTime?: LocalTimeJson; endTime?: LocalTimeJson; timeOffStartTime?: LocalTimeJson; timeOffEndTime?: LocalTimeJson };
  type Table = { staffId: string; timeSlots?: Slot[] };
  const minutes = new Map<string, number>();
  let sample = "none";
  for (let page = 0; ; page++) {
    const r = await phorest<{ _embedded?: Record<string, Table[]>; page?: { totalPages: number } }>(
      `/staff/worktimetable?from_date=${from}&to_date=${to}&size=100&page=${page}`,
    );
    const tables = Object.values(r._embedded ?? {})[0] ?? [];
    for (const t of tables) {
      for (const s of t.timeSlots ?? []) {
        if (sample === "none" && s.type === "WORKING") sample = `start=${JSON.stringify(s.startTime)}`.slice(0, 80);
        if (s.type !== "WORKING") continue;
        const a = ltMins(s.startTime), b = ltMins(s.endTime);
        if (a === null || b === null || b <= a) continue;
        const oa = ltMins(s.timeOffStartTime), ob = ltMins(s.timeOffEndTime);
        const off = oa !== null && ob !== null && ob > oa ? Math.min(b, ob) - Math.max(a, oa) : 0;
        minutes.set(t.staffId, (minutes.get(t.staffId) ?? 0) + (b - a) - Math.max(0, off));
      }
    }
    if (!r.page || page + 1 >= r.page.totalPages) break;
  }
  return { minutes, sample };
}

