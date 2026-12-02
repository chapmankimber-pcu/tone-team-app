import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import Header from "@/components/Header";
import Back from "@/components/Back";
import { getMe, supabaseServer } from "@/lib/supabase/server";
import { stamp } from "@/lib/dates";
import { notify } from "@/lib/push";
import { listProducts } from "@/lib/phorest";

// Employee product orders (replaces the old Jotform "PRODUCT ORDERING FORM", Kimber 2026-12-02).
const PAY = ["Paycheck withdrawal", "Card"] as const;
const STEPS = ["Requested", "Ordered", "Ready", "Picked up"] as const;
const NEXT: Record<string, string> = { Requested: "Ordered", Ordered: "Ready", Ready: "Picked up" };
const NEXT_LABEL: Record<string, string> = { Requested: "Mark ordered", Ordered: "Mark ready", Ready: "Mark picked up" };

async function place(fd: FormData) {
  "use server";
  const me = await getMe();
  const items = [String(fd.get("pick") ?? "").trim(), String(fd.get("items") ?? "").trim()].filter(Boolean).join("\n");
  const pay = String(fd.get("pay") ?? "");
  if (!me || !items || !(PAY as readonly string[]).includes(pay)) return;
  if (pay === "Card" && fd.get("agree") !== "1") redirect("/more/shopping/orders?e=agree");
  const sb = await supabaseServer();
  await sb.from("employee_orders").insert({ staff_id: me.id, items, pay, note: String(fd.get("note") ?? "").trim() || null });
  await notify({ roles: ["manager"] }, { title: "New employee order", body: `${me.first_name}: ${items.replace(/\s+/g, " ").slice(0, 120)} (${pay})`, url: "/more/shopping/orders" });
  revalidatePath("/more/shopping/orders");
  redirect("/more/shopping/orders?sent=1");
}

async function advance(fd: FormData) {
  "use server";
  const me = await getMe();
  if (me?.role !== "manager") return;
  const sb = await supabaseServer();
  const to = String(fd.get("to"));
  if (!(STEPS as readonly string[]).includes(to)) return;
  const { data: o } = await sb.from("employee_orders").update({ status: to, updated_at: new Date().toISOString() }).eq("id", String(fd.get("id"))).select("staff_id, items, pay, paid").single();
  if (o && to === "Ready") await notify({ staffIds: [o.staff_id] }, { title: "Your product order is here", body: `${o.items.replace(/\s+/g, " ").slice(0, 100)}${o.pay === "Card" && !o.paid ? ". Please pay by card and tap “I paid” in the app." : ""}`, url: "/more/shopping/orders" });
  revalidatePath("/more/shopping/orders");
}

async function markPaid(fd: FormData) {
  "use server";
  const me = await getMe();
  if (!me) return;
  const sb = await supabaseServer();
  const paid = fd.get("v") === "1";
  const { data: o } = await sb.from("employee_orders").update({ paid, updated_at: new Date().toISOString() }).eq("id", String(fd.get("id"))).select("items").single();
  if (o && paid && me.role !== "manager") await notify({ roles: ["manager"] }, { title: "Employee order paid", body: `${me.first_name} paid by card: ${o.items.replace(/\s+/g, " ").slice(0, 100)}`, url: "/more/shopping/orders" });
  revalidatePath("/more/shopping/orders");
}

async function cancel(fd: FormData) {
  "use server";
  const sb = await supabaseServer();
  await sb.from("employee_orders").delete().eq("id", String(fd.get("id"))).eq("status", "Requested");
  revalidatePath("/more/shopping/orders");
}

type Order = { id: string; items: string; pay: string; paid: boolean; status: string; note: string | null; created_at: string; updated_at: string; staff?: unknown };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const me = (await getMe())!;
  const isManager = me.role === "manager";
  const sb = await supabaseServer();
  const since = new Date(Date.now() - 30 * 864e5).toISOString();
  const [{ data: mine }, { data: all }, products] = await Promise.all([
    sb.from("employee_orders").select("id, items, pay, paid, status, note, created_at, updated_at").eq("staff_id", me.id).or(`status.neq.Picked up,updated_at.gte.${since}`).order("created_at", { ascending: false }),
    isManager
      ? sb.from("employee_orders").select("id, items, pay, paid, status, note, created_at, updated_at, staff:staff_id(first_name)").or(`status.neq.Picked up,updated_at.gte.${since}`).order("created_at")
      : Promise.resolve({ data: null }),
    listProducts().catch(() => []),
  ]);
  const names = [...new Set(products.map((p) => (p.brand && !p.name.toLowerCase().includes(p.brand.toLowerCase()) ? `${p.brand} ${p.name}` : p.name)))].sort();
  const tag = (o: Order) => <span className={`tag ${o.status === "Ready" ? "ok" : o.status === "Picked up" ? "" : "low"}`}>{o.status}</span>;
  const payLine = (o: Order) => `${o.pay}${o.pay === "Card" ? (o.paid ? " · paid ✓" : " · not paid yet") : ""}`;

  return (
    <>
      <Header title="Employee orders" sub="Products for you, ordered with the salon's order" />
      <main>
        <Back />
        <nav className="seg">
          {["Supplies", "Backbar", "Retail"].map((l) => <a key={l} className="segbtn" href={`/more/shopping?list=${l}`}>{l}</a>)}
          <a className="segbtn" href="/more/shopping/orders" aria-pressed>My orders</a>
        </nav>
        {sp.sent && <div className="warn">Order sent. Kimber will see it, and you&apos;ll get a ping when it&apos;s here.</div>}
        {sp.e === "agree" && <div className="warn">Paying by card? Tick the box so Kimber knows you&apos;ll pay before the order is placed.</div>}

        {isManager && (
          <>
            {STEPS.filter((s) => s !== "Picked up").map((s) => {
              const rows = ((all ?? []) as Order[]).filter((o) => o.status === s);
              return (
                <div key={s}>
                  <div className="label">{s === "Requested" ? "New orders" : s === "Ordered" ? "Ordered, waiting to arrive" : "Here, waiting for pickup"}</div>
                  <div className="card">
                    {rows.length ? rows.map((o) => (
                      <div className="li" key={o.id}>
                        <div className="tx">
                          <b>{(o.staff as { first_name: string } | null)?.first_name ?? "Someone"}</b>
                          <p style={{ margin: "2px 0", whiteSpace: "pre-wrap" }}>{o.items}</p>
                          <small>{payLine(o)} · {stamp(o.created_at)}</small>
                          {o.note && <small>“{o.note}”</small>}
                          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                            <form action={advance}><input type="hidden" name="id" value={o.id} /><input type="hidden" name="to" value={NEXT[o.status]} /><button className="minibtn dark">{NEXT_LABEL[o.status]}</button></form>
                            {o.pay === "Card" && <form action={markPaid}><input type="hidden" name="id" value={o.id} /><input type="hidden" name="v" value={o.paid ? "0" : "1"} /><button className="minibtn">{o.paid ? "Undo paid" : "Mark paid"}</button></form>}
                          </div>
                        </div>
                      </div>
                    )) : <p style={{ margin: 0 }}>None.</p>}
                  </div>
                </div>
              );
            })}
            <p className="note">Picked-up orders drop off after 30 days. Paycheck withdrawals still need to go through payroll as usual.</p>
          </>
        )}

        <div className="label">Order something</div>
        <form action={place} className="card">
          <label htmlFor="pq" style={{ marginTop: 0 }}>Product</label>
          <input id="pq" name="pick" list="prods" placeholder="Start typing to search Tone's products" />
          <datalist id="prods">{names.map((n) => <option key={n} value={n} />)}</datalist>
          <label htmlFor="it">More products, sizes or how many (optional)</label>
          <textarea id="it" name="items" rows={3} placeholder="Heart of Glass conditioner too, 1 each" />
          <label htmlFor="pay">How are you paying?</label>
          <select id="pay" name="pay">{PAY.map((p) => <option key={p}>{p}</option>)}</select>
          <label style={{ display: "flex", gap: 8, alignItems: "flex-start", fontWeight: 400 }}>
            <input type="checkbox" name="agree" value="1" style={{ width: "auto", marginTop: 3 }} />
            <span>If I pay by card, I&apos;ll pay before the order is placed and let Kimber know.</span>
          </label>
          <label htmlFor="nt">Anything else? (optional)</label>
          <input id="nt" name="note" placeholder="Need it by Friday, travel size if they have it…" />
          <button className="btn">Send order</button>
        </form>

        <div className="label">My orders</div>
        <div className="card">
          {(mine ?? []).length ? ((mine ?? []) as Order[]).map((o) => (
            <div className="li" key={o.id}>
              <div className="tx">
                <p style={{ margin: 0, whiteSpace: "pre-wrap" }}><b>{o.items}</b></p>
                <small>{payLine(o)} · sent {stamp(o.created_at)}</small>
                <div style={{ display: "flex", gap: 8 }}>
                  {o.pay === "Card" && !o.paid && <form action={markPaid}><input type="hidden" name="id" value={o.id} /><input type="hidden" name="v" value="1" /><button className="minibtn dark">I paid</button></form>}
                  {o.status === "Requested" && <form action={cancel}><input type="hidden" name="id" value={o.id} /><button className="linkbtn">Cancel</button></form>}
                </div>
              </div>
              {tag(o)}
            </div>
          )) : <p style={{ margin: 0 }}>No orders yet.</p>}
        </div>
      </main>
    </>
  );
}
