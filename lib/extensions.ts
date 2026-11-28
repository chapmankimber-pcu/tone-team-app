// Extension catalog from Kimber (2026-11-27). Tape-ins for Muse + Drop Dead were "I believe": check against an invoice.
export const EXT: Record<string, { len: number[]; tex: string[]; m: Record<string, string[]> }> = {
  "Invisible Bead Extensions": { len: [16, 18, 20, 22, 24], tex: ["Straight", "Wavy"], m: { Wefts: ["Half pack", "Full pack"] } },
  Orah: { len: [18, 22], tex: ["Straight", "Natural wave", "Elite wave", "Super curl"], m: { Wefts: ["Per weft"], "Keratin bonds": ["25g bundle"] } },
  "Muse Hair": { len: [18, 22, 24, 26], tex: ["Straight", "Wavy"], m: { Wefts: ["Half pack", "Full pack"], "Keratin bonds": ["75g bundle"], "Tape-ins": ["Pack of 20"] } },
  "Line One": { len: [18, 22], tex: ["Straight", "Wavy"], m: { Wefts: ["Half pack (one piece)"], "Keratin bonds": ["75g bundle"] } },
  "Drop Dead": { len: [18, 20, 22, 24], tex: ["Straight", "Wavy"], m: { Wefts: ["Half pack (one piece)"], "Keratin bonds": ["75g bundle"], "Tape-ins": ["Pack of 20"] } },
};
export const TAX = 0.07; // Indiana sales tax
