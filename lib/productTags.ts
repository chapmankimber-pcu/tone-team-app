// Product finder concern tags. Phorest has no concern field, so these rules
// match product names. Reviewed and corrected by Kimber 2026-11-27.
// A product that matches no rule still shows under "All" (managers see it flagged).

export const CONCERNS = [
  "Damaged", "Dry", "Strength", "Color care", "Blonde care", "Curls", "Frizz", "Thick or coarse",
  "Fine or flat", "Shine", "Anti-aging", "Beautifying", "Thinning", "Sensitive scalp", "Oily scalp",
  "Dandruff", "Scalp detox", "Sun care", "At home treatments", "Hold", "Texture", "Volume",
  "Everyday", "Gift sets",
] as const;

type Rule = [RegExp, string[]];

const RULES: Rule[] = [
  [/HEART OF GLASS/, ["Blonde care"]],
  [/ALCHEMIC|\bMINU\b/, ["Color care"]],
  [/\bNOUNOU\b|NOURISHING/, ["Damaged"]],
  [/\bMOMO\b/, ["Dry"]],
  [/\bMELU\b/, ["Strength"]],
  [/LOVE SMOOTHING/, ["Frizz", "Thick or coarse"]],
  [/CURL/, ["Curls"]],
  [/\bVOLU\b/, ["Fine or flat"]],
  [/\bDEDE\b(?!.*HAND WASH)/, ["Everyday"]],
  [/(\bOI\b|LIQUID LUSTER)(?!.*(BODY WASH|HAND BALM))/, ["Shine", "Everyday"]],
  [/ENERGIZING/, ["Thinning"]],
  [/CALMING/, ["Sensitive scalp"]],
  [/PURIFYING/, ["Dandruff"]],
  [/REBALANCING/, ["Oily scalp"]],
  [/DETOXIFYING|\bSOLU\b/, ["Scalp detox", "Oily scalp"]],
  [/WELL-BEING/, ["Everyday"]],
  [/RENEWING/, ["Anti-aging"]],
  [/REPLUMPING/, ["Fine or flat", "Anti-aging"]],
  [/LIQUID SPELL/, ["Fine or flat", "Strength"]],
  [/\bEPRES\b/, ["Strength", "Damaged"]],
  [/^(?!BACKBAR).*RESTORING/, ["Beautifying"]],
  [/\bSU\b/, ["Sun care"]],
  [/(LET IT GO|PURITY|QUICK FIX|RENAISSANCE|RESTLESS|SPOTLIGHT|WAKE-UP) HAIR MASK/, ["At home treatments"]],
  [/^(?!.*CURL).*(\bGEL\b|HAIRSPRAY|STRONG DRY WAX|POMADE|FINISHING GUM|CLAY)/, ["Hold"]],
  [/DRY TEXTURIZER|SEA SALT SPRAY|TEXTURIZING|DRY WAX FINISH|PLIABLE PASTE/, ["Texture"]],
  [/VOLUME BOOSTING MOUSSE|BLOW DRY PRIMER/, ["Volume"]],
  [/DRY SHAMPOO/, ["Oily scalp", "Volume"]],
  [/OIL NON OIL|SHINE WAX|SHIMMERING MIST|INVISIBLE SERUM|RELAXING MOISTURIZING FLUID/, ["Frizz", "Shine"]],
];

export function tagsFor(name: string, category: string): string[] {
  const n = name.toUpperCase();
  const out = new Set<string>();
  if (category.toUpperCase() === "HOLIDAY") out.add("Gift sets");
  for (const [re, tags] of RULES) if (re.test(n)) tags.forEach((t) => out.add(t));
  return CONCERNS.filter((c) => out.has(c));
}

/** Not retail for guests: extensions, tools, backbar. Hidden from the Products tab. */
export function hiddenFromFinder(name: string, brand: string, category: string): boolean {
  const n = name.toUpperCase(), b = brand.toUpperCase(), c = category.toUpperCase();
  return c === "EXTENSIONS" || c === "BENEFITS" || b === "TONE SALON" || b === "BRAND" || n.startsWith("BACKBAR") || /\bWEFT\b/.test(n);
}
