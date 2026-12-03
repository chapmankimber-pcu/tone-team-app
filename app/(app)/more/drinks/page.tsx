import Header from "@/components/Header";
import Back from "@/components/Back";
import { getMe } from "@/lib/supabase/server";

// Winter drink recipes for the coffee station (Kimber 2026-12-03). 12 oz mug, Nespresso + external milk foamer.
const DRINKS: { name: string; iced: boolean; steps: string[] }[] = [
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
      "Stir in 1 Tbsp vanilla syrup",
      "Add 5 oz foamed milk",
      "Top with whipped cream and red sprinkles",
    ],
  },
  {
    name: "Italian Espresso & Chocolate",
    iced: false,
    steps: [
      "1 espresso pod in a small cup",
      "One square of the seasonal chocolate on the saucer",
    ],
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

export default async function Page() {
  await getMe();
  return (
    <>
      <Header title="Winter drinks" sub="12 oz mug · Nespresso · milk foamer" />
      <main className="drinks">
        <Back />
        {DRINKS.map((d) => (
          <div className="card" key={d.name}>
            <h2 style={{ margin: "0 0 2px", fontSize: 20 }}>{d.name}</h2>
            <p className="note" style={{ margin: "0 0 8px" }}>{d.iced ? "Hot or iced" : "Hot"}</p>
            <ol style={{ margin: 0, paddingLeft: 22, fontSize: 17, lineHeight: 1.5 }}>
              {d.steps.map((s) => <li key={s}>{s}</li>)}
            </ol>
          </div>
        ))}
        <div className="card">
          <h2 style={{ margin: "0 0 8px", fontSize: 20 }}>Making it iced</h2>
          <ol style={{ margin: 0, paddingLeft: 22, fontSize: 17, lineHeight: 1.5 }}>
            <li>Stir the syrups into the espresso first</li>
            <li>Pour over ice</li>
            <li>Use cold milk instead of foamed milk</li>
            <li>Peppermint Mocha and Grinch Matcha still get whipped cream on top</li>
          </ol>
        </div>
      </main>
    </>
  );
}
