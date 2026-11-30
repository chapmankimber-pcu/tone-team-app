import { isUpgrade } from "@/lib/upgrades";

// Today's focus: each stylist gets the ONE area where they are furthest behind, with a plan
// built from their actual guests today (Kimber 2026-11-29: not "rebooking" for everyone).
//
// How the gap is scored (bigger = further behind), so the areas compare fairly:
//   service / retail: (where you should be by now - where you are) / period goal
//   retention:        (60% needed for a price increase - your rate) / 60%
// Rebooking today's guests is the fallback when nothing is behind.

export type FocusGuest = { clientId: string; name: string; start: number; services: string[]; rebooked: boolean };
export type Focus = {
  key: "service" | "retail" | "retention" | "rebook" | "prebook" | "upgrade" | "newguests" | "utilization" | "none";
  title: string;
  why: string;
  plan: string[];
  guests: FocusGuest[];
};

const money = (n: number) => "$" + Math.round(n).toLocaleString("en-US");

// Tone is open Tuesday to Friday plus every other Saturday (Kimber 2026-11-30).
// `satAnchor` is any one open Saturday (YYYY-MM-DD); Saturdays an even number of weeks from it are open.
// First known open Saturday: 2026-12-05 (Kimber 2026-11-30). A settings row "open_saturday" can override it.
const DAY = 864e5;
const SAT_ANCHOR = "2026-12-05";
// Whole-salon closures (inclusive). Holiday break 2026-12-24 to 2027-01-04 (Kimber 2026-11-30).
const CLOSED: [string, string][] = [["2026-12-24", "2027-01-04"]];
export function openDays(a: string, b: string, satAnchor: string | null = SAT_ANCHOR): number {
  let n = 0;
  for (let t = Date.parse(a); t <= Date.parse(b); t += DAY) {
    const iso = new Date(t).toISOString().slice(0, 10);
    if (CLOSED.some(([x, y]) => iso >= x && iso <= y)) continue;
    const wd = new Date(t).getUTCDay();
    if (wd >= 2 && wd <= 5) n++;
    else if (wd === 6 && satAnchor && Math.round((t - Date.parse(satAnchor)) / DAY / 7) % 2 === 0) n++;
  }
  return n;
}
const dayBefore = (d: string) => new Date(Date.parse(d) - DAY).toISOString().slice(0, 10);

export function pickFocus(o: {
  today: string;
  guests: FocusGuest[];
  forecast: number;
  period: { starts_on: string; ends_on: string } | null;
  svc: number; svcGoal: number;
  prod: number; prodGoal: number;
  retention: number | null; // 0-100, last nightly check
  upgrades?: Set<string>; // service names in Phorest's Upgrades category
  satAnchor?: string | null;
  // Last month's biggest scorecard miss (Kimber's targets), e.g. { key: "pre", value: 52, target: 70 }.
  lastMonth?: { key: string; label: string; value: number; target: number } | null;
}): Focus {
  const { today, guests, period } = o;
  const notRebooked = guests.filter((g) => !g.rebooked);
  const scores: { key: Focus["key"]; gap: number }[] = [];

  let svcBehind = 0, prodLeftPerDay = 0, daysLeft = 0;
  if (period && today >= period.starts_on && today <= period.ends_on) {
    const sat = o.satAnchor ?? SAT_ANCHOR;
    const total = Math.max(1, openDays(period.starts_on, period.ends_on, sat));
    const elapsed = today > period.starts_on ? openDays(period.starts_on, dayBefore(today), sat) : 0; // open days finished before today
    daysLeft = total - elapsed;
    const share = elapsed / total;
    if (o.svcGoal) {
      svcBehind = o.svcGoal * share - o.svc;
      scores.push({ key: "service", gap: svcBehind / o.svcGoal });
    }
    if (o.prodGoal) {
      const behind = o.prodGoal * share - o.prod;
      prodLeftPerDay = Math.max(0, o.prodGoal - o.prod) / Math.max(1, daysLeft);
      scores.push({ key: "retail", gap: behind / o.prodGoal });
    }
  }
  if (o.retention !== null && o.retention < 60) scores.push({ key: "retention", gap: (60 - o.retention) / 60 });
  const LM: Record<string, Focus["key"]> = { pre: "prebook", upg: "upgrade", new: "newguests", util: "utilization" };
  const lm = o.lastMonth && LM[o.lastMonth.key] ? o.lastMonth : null;
  if (lm) scores.push({ key: LM[lm.key], gap: (lm.target - lm.value) / lm.target });

  const top = scores.filter((s) => s.gap > 0.02).sort((a, b) => b.gap - a.gap)[0];

  if (top?.key === "retail") {
    return {
      key: "retail", title: "retail",
      why: `Retail is your biggest gap: ${money(o.prod)} of ${money(o.prodGoal)} so far. To finish on goal you need about ${money(prodLeftPerDay)} a day for the ${daysLeft} open day${daysLeft === 1 ? "" : "s"} left.`,
      plan: [
        `Today's retail target: ${money(prodLeftPerDay)}.`,
        "During each service, choose one product for that guest's hair goal and use it on them.",
        "At the mirror, put it in their hands and say what it does for them. Ring it up before checkout.",
      ],
      guests,
    };
  }
  if (top?.key === "service") {
    // Add-ons = Phorest's Upgrades category, plus Kimber's named list in case a name differs (2026-11-30).
    const isAddon = (s: string) => isUpgrade(s, o.upgrades);
    const open = guests.filter((g) => !g.services.some(isAddon));
    return {
      key: "service", title: "service sales",
      why: `Service sales are your biggest gap: about ${money(svcBehind)} behind where you'd be on pace for ${money(o.svcGoal)}.`,
      plan: [
        open.length
          ? `Offer one upgrade from the Upgrades menu in the consultation for the ${open.length} guest${open.length === 1 ? "" : "s"} below who don't have one booked.`
          : "Every guest today already has an upgrade, so look for an upgrade (more foils, longer service) in each consultation.",
        "Before they leave, book their next visit with the full service they need, not just a quick fix.",
        `Today is on the books for ${money(o.forecast)}. Every upgrade moves you closer to pace.`,
      ],
      guests: open.length ? open : guests,
    };
  }
  const LMNAME: Record<string, string> = { pre: "prebook rate", upg: "upgrade rate", util: "utilization" };
  const last = !lm ? "" : lm.key === "new"
    ? `Last month you had ${Math.round(lm.value)} new guest${Math.round(lm.value) === 1 ? "" : "s"}. The goal is ${lm.target}.`
    : `Last month your ${LMNAME[lm.key]} was ${Math.round(lm.value)}%. The goal is ${lm.target}%.`;
  if (top?.key === "prebook") {
    return {
      key: "prebook", title: "prebooking", why: last,
      plan: [
        "Book every guest's next visit at the chair, before checkout. Don't wait for the front desk.",
        "Say why the timing matters: \"Your color will look best if we see you in 6 weeks.\"",
        notRebooked.length ? `${notRebooked.length === 1 ? "1 guest today doesn't" : `${notRebooked.length} guests today don't`} have a next visit yet.` : "Everyone today already has a next visit. Keep that streak going.",
      ],
      guests: notRebooked.length ? notRebooked : guests,
    };
  }
  if (top?.key === "upgrade") {
    const open = guests.filter((g) => !g.services.some((s) => isUpgrade(s, o.upgrades)));
    return {
      key: "upgrade", title: "upgrades", why: last,
      plan: [
        open.length ? `Recommend one upgrade in the consultation for the ${open.length} guest${open.length === 1 ? "" : "s"} below without one: gloss refresh, a treatment or a scalp facial.` : "Every guest today already has an upgrade booked. Great!",
        "Name the result, not the product: shine, softness, healthier scalp.",
        "Half of all visits with an upgrade is the goal.",
      ],
      guests: open.length ? open : guests,
    };
  }
  if (top?.key === "newguests") {
    return {
      key: "newguests", title: "new guests", why: last,
      plan: [
        "Ask every happy guest today: \"Who do you know who'd love this?\" and hand them your card.",
        "Post one before and after from today (Social media > Share my work).",
        "The goal is 10 new guests a month until you're 70% booked.",
      ],
      guests,
    };
  }
  if (top?.key === "utilization") {
    return {
      key: "utilization", title: "filling your book", why: last,
      plan: [
        "Prebook every guest today before they leave.",
        "Post your open spots this week in your stories.",
        "Ask guests who'd like a text if an earlier spot opens up.",
      ],
      guests: notRebooked.length ? notRebooked : guests,
    };
  }
  if (top?.key === "retention") {
    return {
      key: "retention", title: "guests coming back",
      why: `Your 90-day return rate is ${o.retention}%. You need 60% to qualify for a price increase.`,
      plan: [
        "Before each guest leaves, book their next visit with you. Tell them why the timing matters (color fade, cut shape).",
        "Write one personal note in their Phorest file so the next visit picks up where you left off.",
        "If a guest won't book, offer to text them a reminder two weeks before they'll need you.",
      ],
      guests: notRebooked.length ? notRebooked : guests,
    };
  }
  if (notRebooked.length) {
    return {
      key: "rebook", title: "rebooking",
      why: scores.length ? "You're on pace on your goals. Keep it that way by filling your future book." : "Fill your future book with today's guests.",
      plan: [`${notRebooked.length === 1 ? "1 guest doesn't" : `${notRebooked.length} guests don't`} have their next visit booked with you yet. Book it at the chair, before checkout.`],
      guests: notRebooked,
    };
  }
  return { key: "none", title: "keep it up", why: "You're on pace and every guest today is rebooked.", plan: [], guests: [] };
}
