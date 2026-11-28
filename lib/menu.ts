// How soon a guest should come back, by service category.
// Kimber to confirm these (they started as the preview's sample values, 2026-11-27).
export const REBOOK_WEEKS: Record<string, string> = {
  "THE CUTTING SESSIONS": "6–8 wks",
  "NEW GUEST COMPLETE SESSIONS": "8 wks",
  "LOYAL GUEST TAILORED SESSIONS": "8 wks",
  "THE EXPRESS SESSIONS": "4–6 wks",
  "THE EXTENSION SESSIONS": "6–8 wks",
  "THE BLOWOUTS": "1 wk",
  "THE SCALP FACIALS": "4 wks",
  "THE WAXING": "4 wks",
};

/** "THE CUTTING SESSIONS" -> "Cutting Sessions". Leaves mixed-case names alone. */
export function nice(cat: string): string {
  if (cat !== cat.toUpperCase()) return cat;
  return cat.replace(/^THE /, "").toLowerCase().replace(/\b\w/g, (m) => m.toUpperCase());
}
