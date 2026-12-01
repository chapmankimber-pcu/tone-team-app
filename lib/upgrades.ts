// Upgrades = Phorest's "Upgrades" category plus Kimber's named list (2026-11-30):
// Gloss refresh, Standard / Tailored / Demineralizing treatment, Beautiful & Tailored,
// Express Scalp Facial, any waxing service.
export const UPGRADE_NAMES = /gloss refresh|standard treatment|tailored treatment|demineraliz|beautiful\s*(&|and)\s*tailored|scalp facial|wax/i;
export const isUpgrade = (name: string, upgradeSet?: Set<string>) => !!upgradeSet?.has(name.trim().toLowerCase()) || UPGRADE_NAMES.test(name);
// Color services: any Phorest service category with color words in it.
export const COLOR_CATEGORY = /colou?r|blond|highlight|balayage|foil|lighten|gloss/i;
// Phorest's category names didn't match (Nov 2026 run found none), so also check the service name.
export const COLOR_NAME = /colou?r|blond|highlight|balayage|babylight|foil|lighten|gloss|toner|root|ombre|vivid|lowlight|bleach|lift/i;
export const isColor = (name: string, category?: string) => COLOR_CATEGORY.test(category ?? "") || (COLOR_NAME.test(name) && !/gloss refresh/i.test(name) && !/wax/i.test(name));
