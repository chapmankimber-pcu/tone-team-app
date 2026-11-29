import "server-only";
import { supabaseAdmin } from "@/lib/supabase/server";
import { todayISO } from "@/lib/dates";

export const ALLOWANCE_RATE = 0.01; // Kimber 2026-11-28: 1% of their total revenue, yearly

// Kimber 2026-11-28: 2026 allowances were handled outside the app, so tracking starts fresh in 2027.
export const ALLOWANCE_START = "2027-01-01";

export type Allowance = { notYet?: boolean; year: number; revenue: number; earned: number; approved: number; pending: number; left: number; since: string | null };

/** Education allowance for one person this calendar year. Revenue comes from the synced Phorest sales. */
export async function allowanceFor(staffId: string): Promise<Allowance> {
  const today = todayISO();
  const year = Number(today.slice(0, 4));
  if (today < ALLOWANCE_START) return { notYet: true, year, revenue: 0, earned: 0, approved: 0, pending: 0, left: 0, since: null };
  const admin = supabaseAdmin();
  const [{ data: sales }, { data: reqs }, { data: first }] = await Promise.all([
    admin.from("daily_sales").select("service_net, product_net").eq("staff_id", staffId).gte("day", `${year}-01-01`).lte("day", today),
    admin.from("learn_requests").select("status, cost, travel_cost, approved_amount, created_at").eq("staff_id", staffId).gte("created_at", `${year}-01-01`),
    admin.from("daily_sales").select("day").gte("day", `${year}-01-01`).order("day").limit(1).maybeSingle(),
  ]);
  const revenue = (sales ?? []).reduce((t, r) => t + Number(r.service_net) + Number(r.product_net), 0);
  const earned = Math.round(revenue * ALLOWANCE_RATE * 100) / 100;
  const approved = (reqs ?? []).filter((r) => r.status === "approved").reduce((t, r) => t + Number(r.approved_amount ?? 0), 0);
  const pending = (reqs ?? []).filter((r) => r.status === "pending").reduce((t, r) => t + Number(r.cost) + Number(r.travel_cost), 0);
  return { year, revenue, earned, approved, pending, left: Math.round((earned - approved) * 100) / 100, since: first?.day ?? null };
}

export const money = (n: number) => n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
