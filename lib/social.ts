import { TZ, todayISO } from "@/lib/dates";

export const KINDS = ["Reel", "Post", "Story"] as const;
export type Kind = (typeof KINDS)[number];
export const FILE_LABELS = ["Before", "After", "Process", "Finished"] as const;
export const MAX_FILES = 10;
export const MAX_VIDEO_SECONDS = 60;

/** Monday of this salon week, as YYYY-MM-DD. */
export function weekStart(d = new Date()): string {
  const iso = todayISO(d);
  const t = new Date(iso + "T12:00:00Z");
  const dow = (t.getUTCDay() + 6) % 7; // Mon = 0
  t.setUTCDate(t.getUTCDate() - dow);
  return t.toISOString().slice(0, 10);
}
export function addDays(iso: string, n: number): string {
  const t = new Date(iso + "T12:00:00Z");
  t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
}
/** Salon-time month number, 1-12. */
export function monthNow(d = new Date()): number {
  return Number(new Intl.DateTimeFormat("en-US", { timeZone: TZ, month: "numeric" }).format(d));
}
