import "server-only";
import { TZ } from "@/lib/dates";

export type CalEvent = { title: string; start: Date; allDay: boolean; day: string };

/** "20261201" / "20261201T090000" / "20261201T140000Z" -> Date + YYYY-MM-DD (salon time) */
function parseDate(v: string, params: string): { start: Date; allDay: boolean } | null {
  const m = v.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?$/);
  if (!m) return null;
  const [, y, mo, d, h, mi, s, z] = m;
  if (!h) return { start: new Date(`${y}-${mo}-${d}T12:00:00Z`), allDay: true };
  if (z) return { start: new Date(`${y}-${mo}-${d}T${h}:${mi}:${s}Z`), allDay: false };
  // Floating or TZID time: treat as salon time (Indianapolis).
  const asUTC = Date.UTC(+y, +mo - 1, +d, +h, +mi, +s);
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", { timeZone: TZ, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" })
      .formatToParts(new Date(asUTC)).map((x) => [x.type, x.value]),
  );
  const offset = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - asUTC;
  void params;
  return { start: new Date(asUTC - offset), allDay: false };
}

/** Upcoming events from the team's Apple Calendar feed (read only). Recurring events show their next listed date only. */
export async function upcomingEvents(url: string, limit = 5): Promise<CalEvent[]> {
  const res = await fetch(url.replace(/^webcal:/, "https:"), { next: { revalidate: 900 } });
  if (!res.ok) throw new Error(`calendar ${res.status}`);
  const text = (await res.text()).replace(/\r?\n[ \t]/g, ""); // unfold long lines
  const out: CalEvent[] = [];
  for (const block of text.split("BEGIN:VEVENT").slice(1)) {
    const body = block.split("END:VEVENT")[0];
    const line = (name: string) => body.match(new RegExp(`^${name}([^:\\n]*):(.*)$`, "m"));
    const s = line("DTSTART"), t = line("SUMMARY");
    if (!s) continue;
    const d = parseDate(s[2].trim(), s[1]);
    if (!d) continue;
    const title = (t?.[2] ?? "Event").trim().replace(/\\,/g, ",").replace(/\;/g, ";").replace(/\\n/g, " ");
    out.push({ title, ...d, day: new Intl.DateTimeFormat("en-CA", { timeZone: d.allDay ? "UTC" : TZ }).format(d.start) });
  }
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date());
  return out.filter((e) => e.day >= today).sort((a, b) => a.start.getTime() - b.start.getTime()).slice(0, limit);
}
