"use client";
import { useState } from "react";
import type { Product, Service } from "@/lib/phorest";
import { REBOOK_WEEKS, nice } from "@/lib/menu";
import { CONCERNS, hiddenFromFinder, tagsFor } from "@/lib/productTags";

const money = (n: number) => "$" + (Number.isInteger(n) ? n : n.toFixed(2));

export default function MenuView({ services, products: all, isManager }: { services: Service[]; products: Product[]; isManager: boolean }) {
  const [tab, setTab] = useState<"Services" | "Products">("Services");
  const [cat, setCat] = useState("All");
  const [pcat, setPcat] = useState("All");
  const [q, setQ] = useState("");
  const query = q.trim().toLowerCase();

  const cats = [...new Set(services.map((s) => s.category))];
  const products = all
    .filter((p) => !hiddenFromFinder(p.name, p.brand, p.category))
    .map((p) => ({ ...p, tags: tagsFor(p.name, p.category) }));
  const UNTAGGED = "No tag yet";
  const concerns = [
    ...CONCERNS.filter((c) => products.some((p) => p.tags.includes(c))),
    ...(isManager && products.some((p) => !p.tags.length) ? [UNTAGGED] : []),
  ];
  const fits = (p: (typeof products)[number]) =>
    pcat === "All" || (pcat === UNTAGGED ? !p.tags.length : p.tags.includes(pcat));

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
            {["All", ...concerns].map((c) => (
              <button key={c} aria-pressed={c === pcat} onClick={() => setPcat(c)}>{c}</button>
            ))}
          </div>
          <div className="card">
            {products
              .filter((p) => fits(p) && p.name.toLowerCase().includes(query))
              .map((p) => (
                <div className="item" key={p.name + p.brand}>
                  <span>{p.name}</span>
                  <span className="p">{money(p.price)}</span>
                  <span className="m">
                    {p.stock !== null && (
                      <span className={`tag ${p.stock <= 0 ? "hot" : p.low ? "low" : "ok"}`} style={{ margin: "0 6px 0 0" }}>
                        {p.stock <= 0 ? "Out of stock" : `${p.stock} in stock${p.low ? " · low" : ""}`}
                      </span>
                    )}
                    {[p.brand, p.tags.join(", ") || (isManager ? "No concern tag yet" : "")].filter(Boolean).join(" · ")}
                  </span>
                </div>
              ))}
          </div>
        </>
      )}
      <p className="note">Prices and times come live from Phorest (refreshed hourly; stock every 15 minutes). Concern tags are Tone&apos;s own.</p>
    </>
  );
}
