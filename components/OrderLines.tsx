"use client";
import { useState } from "react";

// One line per product, plus "Add item" (Kimber 2026-12-02). Employee price = 50% off retail.
const SIZES = ["Regular", "Travel", "Liter"];
type Prod = { name: string; price: number };
type Line = { product: string; size: string; qty: number };
const money = (n: number) => `$${n.toFixed(2).replace(/\.00$/, "")}`;

export default function OrderLines({ products }: { products: Prod[] }) {
  const [lines, setLines] = useState<Line[]>([{ product: "", size: "Regular", qty: 1 }]);
  const priceOf = (l: Line) => {
    const p = products.find((x) => x.name.toLowerCase() === l.product.trim().toLowerCase());
    return p && p.price > 0 && l.size === "Regular" ? p.price : null;
  };
  const set = (i: number, patch: Partial<Line>) => setLines((ls) => ls.map((l, j) => (j === i ? { ...l, ...patch } : l)));
  const filled = lines.filter((l) => l.product.trim());
  const known = filled.filter((l) => priceOf(l) !== null);
  const total = known.reduce((a, l) => a + (priceOf(l)! / 2) * l.qty, 0);
  return (
    <>
      <datalist id="prods">{products.map((p) => <option key={p.name} value={p.name} />)}</datalist>
      {lines.map((l, i) => {
        const pr = priceOf(l);
        return (
          <div key={i} style={i > 0 ? { borderTop: "1px solid var(--line, #dccfc0)", marginTop: 12, paddingTop: 4 } : undefined}>
            <label htmlFor={`p${i}`} style={i === 0 ? { marginTop: 0 } : undefined}>Product{lines.length > 1 ? ` ${i + 1}` : ""}</label>
            <input id={`p${i}`} list="prods" value={l.product} onChange={(e) => set(i, { product: e.target.value })} placeholder="Start typing to search" required={i === 0} />
            <div className="row2">
              <div><label htmlFor={`s${i}`}>Size</label><select id={`s${i}`} value={l.size} onChange={(e) => set(i, { size: e.target.value })}>{SIZES.map((s) => <option key={s}>{s}</option>)}</select></div>
              <div><label htmlFor={`q${i}`}>How many</label><input id={`q${i}`} type="number" inputMode="numeric" min={1} max={20} value={l.qty} onChange={(e) => set(i, { qty: Math.max(1, Number(e.target.value) || 1) })} /></div>
            </div>
            {l.product.trim() && <small className="note">{pr !== null ? `Retail ${money(pr)} · your price ${money(pr / 2)} each` : l.size !== "Regular" ? "Kimber will confirm the price for this size" : "Price not in Phorest; Kimber will confirm"}</small>}
            {lines.length > 1 && <div><button type="button" className="linkbtn" onClick={() => setLines((ls) => ls.filter((_, j) => j !== i))}>Remove</button></div>}
          </div>
        );
      })}
      <div style={{ marginTop: 10 }}><button type="button" className="minibtn" onClick={() => setLines((ls) => [...ls, { product: "", size: "Regular", qty: 1 }])}>+ Add item</button></div>
      {filled.length > 0 && <p style={{ margin: "8px 0 0" }}><b>Estimated total: {money(total)}</b>{known.length < filled.length ? " plus items Kimber will price" : ""} <small className="note">(50% off retail)</small></p>}
      <input type="hidden" name="lines" value={JSON.stringify(filled)} />
    </>
  );
}
