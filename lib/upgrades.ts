// Upgrades = Phorest's "Upgrades" category plus Kimber's named list (2026-11-30):
// Gloss refresh, Standard / Tailored / Demineralizing treatment, Beautiful & Tailored,
// Express Scalp Facial, any waxing service.
export const UPGRADE_NAMES = /gloss refresh|standard treatment|tailored treatment|demineraliz|beautiful\s*(&|and)\s*tailored|scalp facial|wax/i;
export const isUpgrade = (name: string, upgradeSet?: Set<string>) => !!upgradeSet?.has(name.trim().toLowerCase()) || UPGRADE_NAMES.test(name);
// Color services: any Phorest service category with color words in it.
export const COLOR_CATEGORY = /colou?r|blond|highlight|balayage|foil|lighten|gloss/i;
