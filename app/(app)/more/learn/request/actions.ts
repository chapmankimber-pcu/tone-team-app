"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getMe, supabaseServer } from "@/lib/supabase/server";
import { notify } from "@/lib/push";

const s = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const n = (fd: FormData, k: string) => Math.max(0, Number(s(fd, k).replace(/[$,]/g, "")) || 0);
const d = (fd: FormData, k: string) => (/^\d{4}-\d{2}-\d{2}$/.test(s(fd, k)) ? s(fd, k) : null);

export async function sendRequest(fd: FormData) {
  const me = await getMe();
  if (!me) redirect("/login");
  const row = {
    staff_id: me.id, class_name: s(fd, "class_name"), provider: s(fd, "provider") || null, url: s(fd, "url") || null,
    starts_on: d(fd, "starts_on"), ends_on: d(fd, "ends_on"), cost: n(fd, "cost"), travel_cost: n(fd, "travel_cost"),
    hours_off: s(fd, "hours_off") ? n(fd, "hours_off") : null, why: s(fd, "why") || null, status: "pending",
  };
  if (!row.class_name) redirect("/more/learn/request?e=name");
  const sb = await supabaseServer();
  const { data, error } = await sb.from("learn_requests").insert(row).select("id").single();
  if (error || !data) redirect("/more/learn/request?e=save");
  await notify({ roles: ["manager"] }, { title: `${me.first_name} asked to take a class`, body: `${row.class_name} · $${(row.cost + row.travel_cost).toFixed(0)}`, url: "/more/learn/requests" });
  revalidatePath("/more/learn", "layout");
  redirect("/more/learn/request?sent=1");
}

export async function withdrawRequest(fd: FormData) {
  const me = await getMe();
  if (!me) redirect("/login");
  const sb = await supabaseServer();
  await sb.from("learn_requests").update({ status: "withdrawn" }).eq("id", s(fd, "id")).eq("staff_id", me.id).eq("status", "pending");
  revalidatePath("/more/learn", "layout");
  redirect("/more/learn/request");
}

export async function decideRequest(fd: FormData) {
  const me = await getMe();
  if (me?.role !== "manager") redirect("/more/learn");
  const sb = await supabaseServer();
  const id = s(fd, "id");
  const ok = s(fd, "decision") === "approved";
  const { data: r } = await sb.from("learn_requests").select("staff_id, class_name, cost, travel_cost").eq("id", id).maybeSingle();
  if (!r) redirect("/more/learn/requests");
  const amount = ok ? (s(fd, "approved_amount") ? n(fd, "approved_amount") : Number(r.cost) + Number(r.travel_cost)) : null;
  await sb.from("learn_requests").update({
    status: ok ? "approved" : "declined", approved_amount: amount, review_note: s(fd, "note") || null, reviewed_by: me.id, reviewed_at: new Date().toISOString(),
  }).eq("id", id);
  await notify({ staffIds: [r.staff_id] }, {
    title: ok ? "Your class was approved" : "About your class request",
    body: ok ? `${r.class_name} · $${(amount ?? 0).toFixed(0)} from your education allowance` : `${r.class_name}: ${s(fd, "note") || "Not this time. Talk to Kimber."}`,
    url: "/more/learn/request",
  });
  revalidatePath("/more/learn", "layout");
  redirect("/more/learn/requests?saved=1");
}
