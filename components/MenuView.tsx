"use client";
import { useState } from "react";
import type { Product, Service } from "@/lib/phorest";
import { REBOOK_WEEKS, nice } from "@/lib/menu";
import { hiddenFromFinder } from "@/lib/productTags";

const money = (n: number) => "$" + (Number.isInteger(n) ? n : n.toFixed(2));

export default function MenuView({ services, products: all, isManager }: { services: Service[]; products: Product[]; isManager: boolean }) {
  const [tab, setTab] = useState<"Services" | "Products">("Services");
  const [cat, setCat] = useState("All");
  const [pcat, setPcat] = useState("All");
  const [q, setQ] = useState("");
  const query = q.trim().toLowerCase();

  const cats = [...new Set(services.map((s) => s.category))];
  // Plain products menu with prices, grouped by Phorest category (Kimber 2026-12-03: concern suggestions were off, removed).
  const products = all.filter((p) => !hiddenFromFinder(p.name, p.brand, p.category)).sort((a, b) => a.name.localeCompare(b.name));
  const lines = [...new Set(products.map((p) => p.category))].sort();

  return (
    <>
      <div className="seg">
        {(["Services", "Products"] as const).map((t) => (
          <button key={t} aria-pressed={t === tab} onClick={() => setTab(t)}>{t}</button>
        ))}
      </div>
      <input className="search" placeholder={tab === "Services" ? "Search services" : "Search products"} value={q} onChange={(e) => setQ(e.target.value)} />

      {tab === "Services" ? (
        <>
          <div className="chips">
            {["All", ...cats].map((c) => (
              <button key={c} aria-pressed={c === cat} onClick={() => setCat(c)}>{c === "All" ? "All" : nice(c)}</button>
            ))}
          </div>
          {cats.filter((c) => cat === "All" || c === cat).map((c) => {
            const items = services.filter((s) => s.category === c && s.name.toLowerCase().includes(query));
            if (!items.length) return null;
            return (
              <section key={c}>
                <div className="label">{nice(c)}</div>
                <div className="card">
                  {items.map((s) => (
                    <div className="item" key={s.name}>
                      <span>{s.name}</span>
                      <span className="p">{s.price ? money(s.price) : "Quote"}</span>
                      <span className="m">
                        {s.minutes > 1 ? `${s.minutes} min` : "Time varies"}
                        {REBOOK_WEEKS[c] ? ` · rebook ${REBOOK_WEEKS[c]}` : ""}
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            );
          })}
        </>
      ) : (
        <>
          <div className="chips">
            {["All", ...lines].map((c) => (
              <button key={c} aria-pressed={c === pcat} onClick={() => setPcat(c)}>{c === "All" ? "All" : nice(c)}</button>
            ))}
          </div>
          {lines.filter((c) => pcat === "All" || c === pcat).map((c) => {
            const items = products.filter((p) => p.category === c && (p.name + " " + p.brand).toLowerCase().includes(query));
            if (!items.length) return null;
            return (
              <section key={c}>
                <div className="label">{nice(c)}</div>
                <div className="card">
                  {items.map((p) => (
                    <div className="item" key={p.name + p.brand}>
                      <span>{p.name}</span>
                      <span className="p">{p.price ? money(p.price) : "Ask Kimber"}</span>
                      {p.stock !== null && (
                        <span className="m">
                          <span className={`tag ${p.stock <= 0 ? "hot" : p.low ? "low" : "ok"}`} style={{ margin: 0 }}>
                            {p.stock <= 0 ? "Out of stock" : `${p.stock} in stock${p.low ? " · low" : ""}`}
                          </span>
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            );
          })}
        </>
      )}
      <p className="note">Prices and times come live from Phorest (refreshed hourly; stock every 15 minutes).</p>
    </>
  );
}
