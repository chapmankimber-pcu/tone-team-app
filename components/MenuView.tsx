"use client";
import { useState } from "react";
import type { Product, Service } from "@/lib/phorest";
import { REBOOK_WEEKS, nice } from "@/lib/menu";

const money = (n: number) => "$" + (Number.isInteger(n) ? n : n.toFixed(2));

export default function MenuView({ services, products }: { services: Service[]; products: Product[] }) {
  const [tab, setTab] = useState<"Services" | "Products">("Services");
  const [cat, setCat] = useState("All");
  const [pcat, setPcat] = useState("All");
  const [q, setQ] = useState("");
  const query = q.trim().toLowerCase();

  const cats = [...new Set(services.map((s) => s.category))];
  const pcats = [...new Set(products.map((p) => p.category))].sort();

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
            {["All", ...pcats].map((c) => (
              <button key={c} aria-pressed={c === pcat} onClick={() => setPcat(c)}>{c === "All" ? "All" : nice(c)}</button>
            ))}
          </div>
          <div className="card">
            {products
              .filter((p) => (pcat === "All" || p.category === pcat) && p.name.toLowerCase().includes(query))
              .map((p) => (
                <div className="item" key={p.name + p.brand}>
                  <span>{p.name}</span>
                  <span className="p">{money(p.price)}</span>
                  <span className="m">{[p.brand, nice(p.category)].filter(Boolean).join(" · ")}</span>
                </div>
              ))}
          </div>
        </>
      )}
      <p className="note">Prices and times come live from Phorest (refreshed hourly).</p>
    </>
  );
}
