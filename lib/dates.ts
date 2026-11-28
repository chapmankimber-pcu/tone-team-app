// Everything at Tone runs on salon time.
export const TZ = "America/Indiana/Indianapolis";

export function todayISO(d = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(d); // YYYY-MM-DD
}
export function longDate(d = new Date()): string {
  return new Intl.DateTimeFormat("en-US", { timeZone: TZ, weekday: "long", month: "long", day: "numeric" }).format(d);
}
export function daysUntil(isoDay: string, from = todayISO()): number {
  return Math.round((Date.parse(isoDay) - Date.parse(from)) / 86400000);
}
export function greeting(d = new Date()): string {
  const h = Number(new Intl.DateTimeFormat("en-US", { timeZone: TZ, hour: "numeric", hourCycle: "h23" }).format(d));
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}
/** Monday-based week number, used to rotate the quote of the week. */
export function weekIndex(d = new Date()): number {
  return Math.floor((Date.parse(todayISO(d)) / 86400000 + 3) / 7);
}
export function shortDay(iso: string): string {
  return new Date(iso + "T12:00:00Z").toLocaleDateString("en-US", { timeZone: "UTC", weekday: "short", month: "short", day: "numeric" });
}
export function stamp(ts: string): string {
  return new Intl.DateTimeFormat("en-US", { timeZone: TZ, month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(ts));
}
