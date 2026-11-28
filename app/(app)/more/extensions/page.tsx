import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import Header from "@/components/Header";
import Back from "@/components/Back";
import ExtForm from "@/components/ExtForm";
import { getMe, supabaseServer } from "@/lib/supabase/server";
import { stamp } from "@/lib/dates";
import { TAX } from "@/lib/extensions";
import { notify } from "@/lib/push";

const STEPS = ["requested", "ordered", "arrived", "installed"];
const n = (v: FormDataEntryValue | null) => Number(String(v ?? "").replace(/[$,]/g, "")) || 0;

async function order(fd: FormData) {
  "use server";
  const me = await getMe();
  if (!me) return;
  const sb = await supabaseServer();
  const color = [String(fd.get("color") ?? ""), String(fd.get("color_detail") ?? "").trim()].filter(Boolean);
  await sb.from("extension_orders").insert({
    staff_id: me.id, guest_label: String(fd.get("guest") ?? "").trim(), order_type: String(fd.get("order_type")),
    brand: String(fd.get("brand")), method: String(fd.get("method")), unit: String(fd.get("unit")), length: String(fd.get("length")),
    texture: String(fd.get("texture")), color: color[0], color_detail: color[1] ?? null,
    qty: Math.max(1, n(fd.get("qty"))), unit_price: n(fd.get("unit_price")), tax_rate: TAX,
    paid_status: String(fd.get("paid_status")), amount_paid: fd.get("amount_paid") ? n(fd.get("amount_paid")) : null,
    note: String(fd.get("note") ?? "").trim() || null,
  });
  await notify({ roles: ["manager", "support"] }, { title: "Extensions order", body: `${me.first_name}: ${String(fd.get("brand"))} for ${String(fd.get("guest") ?? "").trim()}`, url: "/more/extensions" });
  redirect("/more/extensions?sent=1");
}
async function advance(fd: FormData) {
  "use server";
  const me = await getMe();
  if (!me || me.role === "stylist") return;
  const sb = await supabaseServer();
  const { data: o } = await sb.from("extension_orders").update({ status: String(fd.get("status")) }).eq("id", String(fd.get("id"))).select("staff_id, guest_label, brand, status").single();
  if (o && (o.status === "ordered" || o.status === "arrived")) await notify({ staffIds: [o.staff_id] }, { title: `Extensions ${o.status}`, body: `${o.brand} for ${o.guest_label}`, url: "/more/extensions" });
  revalidatePath("/more/extensions");
}

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const me = (await getMe())!;
  const canUpdate = me.role !== "stylist";
  const sb = await supabaseServer();
  const { data: orders } = await sb.from("extension_orders")
    .select("id, guest_label, order_type, brand, method, unit, length, texture, color, color_detail, qty, unit_price, tax_rate, paid_status, amount_paid, status, note, created_at, staff:staff_id(first_name)")
    .order("created_at", { ascending: false }).limit(40);
  const open = (orders ?? []).filter((o) => o.status !== "installed");
  return (
    <>
      <Header title="Extensions order" sub="Pick the brand first; the form only shows what it sells" />
      <main>
        <Back />
        {sp.sent && <div className="warn">Order sent. Track it below.</div>}
        <div className="label">{canUpdate ? "Orders" : "My orders"}</div>
        <div className="card">
          {open.length ? open.map((o) => {
            const total = Number(o.qty) * Number(o.unit_price) * (1 + Number(o.tax_rate));
            const next = STEPS[STEPS.indexOf(o.status) + 1];
            return (
              <div className="li" key={o.id}>
                <div className="tx">
                  <b>{o.guest_label} · {o.brand}</b>
                  <small>{o.order_type} · {o.qty} × {o.unit} {o.method.toLowerCase()} · {o.length} {o.texture} · {o.color}{o.color_detail ? ` (${o.color_detail})` : ""}</small>
                  <small>Total ${total.toFixed(2)} · {o.paid_status}{o.amount_paid ? ` ($${Number(o.amount_paid).toFixed(2)})` : ""} · by {(o.staff as unknown as { first_name: string })?.first_name}, {stamp(o.created_at)}</small>
                  {o.note && <small>“{o.note}”</small>}
                  {canUpdate && next && (
                    <form action={advance}><input type="hidden" name="id" value={o.id} /><button className="minibtn dark" name="status" value={next}>Mark {next}</button></form>
                  )}
                </div>
                <span className={`tag ${o.status === "arrived" ? "ok" : "low"}`}>{o.status[0].toUpperCase() + o.status.slice(1)}</span>
              </div>
            );
          }) : <p style={{ margin: 0 }}>No open orders.</p>}
        </div>
        <div className="label">New order</div>
        <ExtForm action={order} />
        <p className="note">No guest contact details are stored here on purpose. Look the guest up in Phorest.</p>
      </main>
    </>
  );
}
