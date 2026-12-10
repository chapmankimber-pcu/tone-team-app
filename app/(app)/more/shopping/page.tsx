import { revalidatePath } from "next/cache";
import Header from "@/components/Header";
import Back from "@/components/Back";
import { getMe, supabaseServer } from "@/lib/supabase/server";
import { stamp } from "@/lib/dates";
import { notify } from "@/lib/push";
import { listProducts } from "@/lib/phorest";
import { hiddenFromFinder } from "@/lib/productTags";

const LISTS = ["Supplies", "Backbar", "Retail"] as const;
const WHERE = ["Costco", "Davines order", "Salon supply order", "Amazon", "Other"];

async function add(fd: FormData) {
  "use server";
  const me = await getMe();
  const item = String(fd.get("item") ?? "").trim();
  if (!me || !item) return;
  const sb = await supabaseServer();
  const level = String(fd.get("level"));
  if (level === "Backordered" && me.role !== "manager") return;
  await sb.from("shopping_items").insert({ list: String(fd.get("list")), item, where_to_buy: String(fd.get("where")), level, added_by: me.id });
  if (level !== "Backordered") await notify({ roles: ["manager", "support"] }, { title: `Shopping list: ${String(fd.get("level")) === "Out" ? "all out" : "running low"}`, body: `${item} (${String(fd.get("where"))}), flagged by ${me.first_name}`, url: `/more/shopping?list=${String(fd.get("list"))}` });
  revalidatePath("/more/shopping");
}
async function bought(fd: FormData) {
  "use server";
  const sb = await supabaseServer();
  const undo = fd.get("undo") === "1";
  await sb.from("shopping_items").update({ bought_at: undo ? null : new Date().toISOString() }).eq("id", String(fd.get("id")));
  revalidatePath("/more/shopping");
}

/** Managers: a backordered item came in (it drops off the list), or move a list item to backordered. */
async function setBackorder(fd: FormData) {
  "use server";
  const me = await getMe();
  if (me?.role !== "manager") return;
  const sb = await supabaseServer();
  const id = String(fd.get("id"));
  if (fd.get("v") === "arrived") await sb.from("shopping_items").update({ bought_at: new Date().toISOString() }).eq("id", id);
  else await sb.from("shopping_items").update({ level: "Backordered" }).eq("id", id);
  revalidatePath("/more/shopping");
}

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const list = (LISTS as readonly string[]).includes(sp.list) ? sp.list : "Supplies";
  const me = (await getMe())!;
  const isManager = me.role === "manager";
  const sb = await supabaseServer();
  const since = new Date(Date.now() - 3 * 864e5).toISOString();
  const { data: items } = await sb.from("shopping_items").select("id, item, where_to_buy, level, added_at, bought_at, staff:added_by(first_name)").eq("list", list).or(`bought_at.is.null,bought_at.gte.${since}`).order("added_at");
  // Backordered (Kimber 2026-12-09): shown in their own box so nobody re-requests them.
  const backordered = (items ?? []).filter((i) => i.level === "Backordered" && !i.bought_at);
  const rest = (items ?? []).filter((i) => !(i.level === "Backordered" && !i.bought_at));
  const groups = [...new Set(rest.map((i) => i.where_to_buy ?? "Other"))];
  // Retail: show Phorest stock while adding and next to each item (Kimber 2026-12-03). Backbar isn't in Phorest's products.
  const retail = list === "Retail" ? (await listProducts().catch(() => [])).filter((p) => !hiddenFromFinder(p.name, p.brand, p.category)) : [];
  const stockOf = (name: string) => retail.find((p) => p.name.toLowerCase() === name.trim().toLowerCase());
  const stockText = (p: { stock: number | null; low: boolean }) => (p.stock === null ? "stock not tracked" : p.stock <= 0 ? "out of stock in Phorest" : `${p.stock} in stock${p.low ? " (low)" : ""}`);
  const lowNow = retail.filter((p) => p.stock !== null && (p.stock <= 0 || p.low)).sort((a, b) => (a.stock ?? 0) - (b.stock ?? 0));
  return (
    <>
      <Header title="Shopping list" sub="Grouped by where to buy" />
      <main>
        <Back />
        <nav className="seg">{LISTS.map((l) => <a key={l} className="segbtn" href={`/more/shopping?list=${l}`} aria-pressed={l === list}>{l}</a>)}<a className="segbtn" href="/more/shopping/orders">My orders</a></nav>
        <form action={add} className="card">
          <input type="hidden" name="list" value={list} />
          <label htmlFor="i" style={{ marginTop: 0 }}>What&apos;s running low? ({list})</label>
          <input id="i" name="item" list={list === "Retail" ? "retail-stock" : undefined} placeholder={list === "Retail" ? "Start typing a product name" : "Coffee pods, toilet paper…"} required />
          {list === "Retail" && <datalist id="retail-stock">{retail.map((p) => <option key={p.name} value={p.name} label={stockText(p)} />)}</datalist>}
          <div className="row2">
            <div><label htmlFor="w">Where to buy</label><select id="w" name="where">{WHERE.map((w) => <option key={w}>{w}</option>)}</select></div>
            <div><label htmlFor="lv">How low?</label><select id="lv" name="level"><option value="Low">Running low</option><option value="Out">All out</option>{isManager && <option value="Backordered">On backorder</option>}</select></div>
          </div>
          <button className="btn">Add to list</button>
        </form>
        {backordered.length > 0 && (
          <>
            <div className="label">On backorder · no need to request these</div>
            <div className="card">
              {backordered.map((i) => (
                <div className="li" key={i.id}>
                  <span className="tx"><b>{i.item}</b><small>{i.where_to_buy ?? ""} · backordered since {stamp(i.added_at)}</small></span>
                  {isManager
                    ? <form action={setBackorder}><input type="hidden" name="id" value={i.id} /><input type="hidden" name="v" value="arrived" /><button className="minibtn">Arrived</button></form>
                    : <span className="tag low">Backordered</span>}
                </div>
              ))}
            </div>
          </>
        )}
        {groups.length ? groups.map((g) => (
          <div key={g}>
            <div className="label">{g}</div>
            <div className="card">
              {rest.filter((i) => (i.where_to_buy ?? "Other") === g).map((i) => (
                <form action={bought} className={`li ${i.bought_at ? "off" : ""}`} key={i.id}>
                  <input type="hidden" name="id" value={i.id} />
                  <input type="hidden" name="undo" value={i.bought_at ? "1" : "0"} />
                  <button className="minibtn" style={{ margin: 0 }} aria-label={i.bought_at ? "Undo bought" : "Mark bought"}>{i.bought_at ? "↺" : "✓"}</button>
                  <span className="tx"><b>{i.item}</b>{list === "Retail" && stockOf(i.item) && <small>Phorest: {stockText(stockOf(i.item)!)}</small>}<small>Flagged by {(i.staff as unknown as { first_name: string } | null)?.first_name ?? "someone"} · {stamp(i.added_at)}{i.bought_at ? ` · bought ${stamp(i.bought_at)}` : ""}</small></span>
                  <span className={`tag ${i.level === "Out" ? "hot" : "low"}`}>{i.level}</span>
                  {isManager && !i.bought_at && <button className="linkbtn" formAction={setBackorder} name="v" value="bo">Backordered</button>}
                </form>
              ))}
            </div>
          </div>
        )) : !backordered.length && <p className="note">Nothing on the {list} list.</p>}
        {list === "Retail" && lowNow.length > 0 && (
          <details className="card" style={{ marginTop: 12 }}>
            <summary><b>Low or out in Phorest ({lowNow.length})</b></summary>
            {lowNow.map((p) => <div className="item" key={p.name}><span>{p.name}</span><span className="m">{stockText(p)}</span></div>)}
          </details>
        )}
        {list === "Backbar" && <p className="note">Backbar items aren&apos;t in Phorest&apos;s product list, so there&apos;s no stock count to show here.</p>}
        <p className="note">Tap ✓ when it&apos;s bought. Bought items drop off after 3 days.{isManager ? " Tap Backordered on an item to move it to the backorder box, and Arrived when it comes in." : ""}</p>
      </main>
    </>
  );
}
