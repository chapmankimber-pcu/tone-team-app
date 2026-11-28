"use client";
import { useState } from "react";
import { EXT, TAX } from "@/lib/extensions";

const money = (n: number) => "$" + n.toFixed(2);

export default function ExtForm({ action }: { action: (fd: FormData) => Promise<void> }) {
  const brands = Object.keys(EXT);
  const [brand, setBrand] = useState(brands[0]);
  const b = EXT[brand];
  const [method, setMethod] = useState(Object.keys(b.m)[0]);
  const m = b.m[method] ? method : Object.keys(b.m)[0];
  const [qty, setQty] = useState(1);
  const [price, setPrice] = useState(0);
  const [paid, setPaid] = useState("Deposit");
  const cost = qty * price, tax = Math.round(cost * TAX * 100) / 100;
  return (
    <form action={action}>
      <div className="card">
        <label htmlFor="g" style={{ marginTop: 0 }}>Guest (first name + last initial)</label>
        <input id="g" name="guest" placeholder="e.g. Taylor Q." required />
        <label htmlFor="o">Order type</label>
        <select id="o" name="order_type"><option>New install</option><option>Move-up / maintenance</option><option>Top-up</option><option>Replacement</option></select>
      </div>
      <div className="label">Hair</div>
      <div className="card">
        <label htmlFor="b" style={{ marginTop: 0 }}>Brand</label>
        <select id="b" name="brand" value={brand} onChange={(e) => setBrand(e.target.value)}>{brands.map((x) => <option key={x}>{x}</option>)}</select>
        <div className="row2">
          <div><label htmlFor="m">Method</label><select id="m" name="method" value={m} onChange={(e) => setMethod(e.target.value)}>{Object.keys(b.m).map((x) => <option key={x}>{x}</option>)}</select></div>
          <div><label htmlFor="u">Sold as</label><select id="u" name="unit" key={brand + m}>{b.m[m].map((x) => <option key={x}>{x}</option>)}</select></div>
        </div>
        <div className="row2">
          <div><label htmlFor="l">Length</label><select id="l" name="length" key={brand + "l"}>{b.len.map((x) => <option key={x} value={`${x}"`}>{x}&quot;</option>)}</select></div>
          <div><label htmlFor="t">Texture</label><select id="t" name="texture" key={brand + "t"}>{b.tex.map((x) => <option key={x}>{x}</option>)}</select></div>
        </div>
        <label htmlFor="c">Color</label>
        <select id="c" name="color"><option>Matched to swatch</option><option>Root, highlight, midlight, lowlight</option></select>
        <input name="color_detail" style={{ marginTop: 8 }} placeholder="Shade name or code" />
      </div>
      <div className="label">Cost &amp; payment</div>
      <div className="card">
        <div className="row2">
          <div><label htmlFor="q" style={{ marginTop: 0 }}>Quantity</label><input id="q" name="qty" type="number" min={1} value={qty} onChange={(e) => setQty(Math.max(1, Number(e.target.value) || 1))} /></div>
          <div><label htmlFor="p" style={{ marginTop: 0 }}>Price each (pre-tax)</label><input id="p" name="unit_price" type="number" min={0} step="0.01" inputMode="decimal" required onChange={(e) => setPrice(Number(e.target.value) || 0)} /></div>
        </div>
        <div className="tot">
          <span>Hair cost</span><b>{money(cost)}</b>
          <span>Sales tax (7%)</span><b>{money(tax)}</b>
          <span className="big">Total budget</span><b className="big">{money(cost + tax)}</b>
        </div>
        <label htmlFor="pd">Has the guest paid?</label>
        <select id="pd" name="paid_status" value={paid} onChange={(e) => setPaid(e.target.value)}><option>Paid in full</option><option>Deposit</option><option>Not yet</option></select>
        {paid === "Deposit" && (<><label htmlFor="a">Amount paid so far</label><input id="a" name="amount_paid" type="number" min={0} step="0.01" inputMode="decimal" /></>)}
        <label htmlFor="n">Note (optional)</label>
        <textarea id="n" name="note" rows={2} />
        <p className="note" style={{ margin: "8px 0 0" }}>If something&apos;s out of stock, the total is your budget for a substitute.</p>
      </div>
      <button className="btn">Submit order</button>
    </form>
  );
}
