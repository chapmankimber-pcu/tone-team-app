// Winter drink recipes for the coffee station (Kimber 2026-12-03). 12 oz mug, Nespresso + external milk foamer.
// Shown inside the Amenities menu card on Home. Swap this list out each season.
export const DRINK_RECIPES_TITLE = "Winter drink recipes";
export const DRINK_RECIPES_SUB = "12 oz mug · Nespresso · milk foamer";

export const DRINKS: { name: string; iced: boolean; steps: string[]; note?: string }[] = [
  {
    name: "Peppermint Mocha Latte",
    iced: true,
    steps: [
      "1 Tbsp chocolate sauce and 1 tsp peppermint syrup in the mug",
      "Brew 1 espresso pod over it and stir",
      "Add 5 oz foamed milk",
      "Top with whipped cream and crushed candy cane",
    ],
  },
  {
    name: "Grinch Matcha",
    iced: true,
    steps: [
      "Whisk 1 tsp matcha into 2 oz hot water until smooth",
      "Stir in 1 Tbsp amaretto syrup",
      "Add 5 oz foamed milk",
      "Top with whipped cream and red sprinkles",
      "Add a candy heart on a toothpick on top of the whipped cream",
    ],
    note: "Amaretto may not be tree nut allergy friendly. Use vanilla syrup instead if a guest has a nut allergy.",
  },
  {
    name: "Italian Espresso & Chocolate",
    iced: false,
    steps: ["1 espresso pod in a small cup", "One square of the seasonal chocolate on the saucer"],
  },
  {
    name: "House Maple Latte",
    iced: true,
    steps: [
      "1 Tbsp pure maple syrup in the mug",
      "Brew 1 espresso pod over it and stir",
      "Top with 6 oz foamed milk",
      "Finish with a pinch of cinnamon",
    ],
  },
];

export const ICED_STEPS = [
  "Stir the syrups into the espresso first",
  "Pour over ice",
  "Use cold milk instead of foamed milk",
  "Peppermint Mocha and Grinch Matcha still get whipped cream on top",
];
