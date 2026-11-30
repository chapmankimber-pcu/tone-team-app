// How each monthly KPI is shown, and Kimber's targets (2026-11-30):
// 80% utilization, 70% prebooking, 50% treatment attachment, 10 new guests a month
// unless the stylist is 70% booked or more, 60% retention (price-increase rule).
export type KpiRow = {
  staff_id: string; month: string; visits: number; color_guests: number; treatments: number; treatment_visits: number;
  prebooked: number; new_guests: number; retention: number | null; service_net: number; product_net: number;
  booked_minutes: number; scheduled_minutes: number | null;
};
type Fmt = "pct" | "num" | "money";
export type KpiDef = { key: string; label: string; fmt: Fmt; value: (r: KpiRow) => number | null; target?: (r: KpiRow) => number | null; tip?: string };

const per = (a: number, b: number) => (b ? a / b : null);
export const utilization = (r: KpiRow) => (r.scheduled_minutes ? Math.round((100 * r.booked_minutes) / r.scheduled_minutes) : null);

export const SECTIONS: { title: string; rows: KpiDef[] }[] = [
  {
    title: "Guests",
    rows: [
      { key: "util", label: "Utilization", fmt: "pct", value: utilization, target: () => 80,
        tip: "Fill open time: prebook every guest before they leave and offer your openings to your waitlist and socials." },
      { key: "color", label: "Color guests", fmt: "num", value: (r) => r.color_guests },
      { key: "treat", label: "Treatments", fmt: "num", value: (r) => r.treatments },
      { key: "total", label: "Total guests", fmt: "num", value: (r) => r.visits },
      { key: "pre", label: "Prebooks", fmt: "pct", value: (r) => (r.visits ? Math.round((100 * r.prebooked) / r.visits) : null), target: () => 70,
        tip: "Book the next visit at the chair, before checkout, and tell the guest why that timing matters." },
      { key: "new", label: "New guests", fmt: "num", value: (r) => r.new_guests, target: (r) => ((utilization(r) ?? 0) >= 70 ? null : 10),
        tip: "Ask every happy guest for a referral, and post one piece of your work this week." },
      { key: "ret", label: "Guest retention", fmt: "pct", value: (r) => r.retention, target: () => 60,
        tip: "Every guest leaves knowing when they need you next, with that visit booked." },
    ],
  },
  {
    title: "Dollars",
    rows: [
      { key: "svc", label: "Service dollars", fmt: "money", value: (r) => Number(r.service_net) },
      { key: "avgsvc", label: "Average service ticket", fmt: "money", value: (r) => per(Number(r.service_net), r.visits) },
      { key: "avgtot", label: "Average total ticket", fmt: "money", value: (r) => per(Number(r.service_net) + Number(r.product_net), r.visits) },
      { key: "retail", label: "Retail per ticket", fmt: "money", value: (r) => per(Number(r.product_net), r.visits) },
      { key: "upg", label: "Upgrade rate", fmt: "pct", value: (r) => (r.visits ? Math.round((100 * r.treatment_visits) / r.visits) : null), target: () => 50,
        tip: "Recommend one upgrade (gloss refresh, a treatment or a scalp facial) in every consultation." },
      { key: "rph", label: "Revenue per hour", fmt: "money", value: (r) => per(Number(r.service_net), r.booked_minutes / 60) },
    ],
  },
];
export const ALL = SECTIONS.flatMap((s) => s.rows);

export function show(fmt: Fmt, v: number | null) {
  if (v === null || !Number.isFinite(v)) return "—";
  if (fmt === "pct") return `${Math.round(v)}%`;
  if (fmt === "money") return "$" + Math.round(v).toLocaleString("en-US");
  return Math.round(v).toLocaleString("en-US");
}

/** Targets missed in a month, biggest miss first (miss = how far short, as a share of the target). */
export function misses(r: KpiRow) {
  return ALL.map((d) => ({ d, v: d.value(r), t: d.target?.(r) ?? null }))
    .filter((x): x is { d: KpiDef; v: number; t: number } => x.v !== null && x.t !== null && x.v < x.t)
    .map((x) => ({ ...x, gap: (x.t - x.v) / x.t }))
    .sort((a, b) => b.gap - a.gap);
}
