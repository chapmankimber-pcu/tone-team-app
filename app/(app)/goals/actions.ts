"use server";
import { revalidatePath } from "next/cache";
import { getMe, supabaseAdmin, supabaseServer } from "@/lib/supabase/server";
import { wrappedLiveKey, YEAR, yearDoneKey, yearStatus } from "@/lib/wrapped";

const STYLES = ["Cheer me on", "Just the numbers", "Push me"];
const num = (v: FormDataEntryValue | null) => Number(String(v ?? "").replace(/[$,\s]/g, "")) || 0;

export async function setCoaching(fd: FormData) {
  const me = await getMe();
  const style = String(fd.get("style"));
  if (!me || !STYLES.includes(style)) return;
  const sb = await supabaseServer();
  await sb.from("coaching_style").upsert({ staff_id: me.id, style });
  revalidatePath("/goals");
}

/** A stylist adds a custom goal for themselves. Managers can also add service/product/team goals. */
export async function addGoal(fd: FormData) {
  const me = await getMe();
  if (!me) return;
  const sb = await supabaseServer();
  const isManager = me.role === "manager";
  const who = isManager ? String(fd.get("who") ?? "me") : "me";
  const metric = isManager ? String(fd.get("metric") ?? "custom") : "custom";
  const title = String(fd.get("title") ?? "").trim();
  const target = num(fd.get("target"));
  const starts = String(fd.get("starts_on") || new Date().toISOString().slice(0, 10));
  const ends = String(fd.get("ends_on") || "");
  if (!target || !ends || (metric === "custom" && !title)) return;
  await sb.from("goals").insert({
    staff_id: who === "team" ? null : who === "me" ? me.id : who,
    metric, title: title || null, target, starts_on: starts, ends_on: ends,
    unit: String(fd.get("unit") ?? "").trim() || null, set_by: me.id,
  });
  revalidatePath("/goals");
}

export async function updateProgress(fd: FormData) {
  const sb = await supabaseServer();
  const id = String(fd.get("id"));
  const progress = num(fd.get("progress"));
  const { data: g } = await sb.from("goals").select("target").eq("id", id).single();
  await sb.from("goals").update({
    progress,
    completed_at: g && progress >= Number(g.target) ? new Date().toISOString() : null,
  }).eq("id", id);
  revalidatePath("/goals");
}

export async function setTarget(fd: FormData) {
  const me = await getMe();
  if (me?.role !== "manager") return;
  const sb = await supabaseServer();
  await sb.from("goals").update({ target: num(fd.get("target")) }).eq("id", String(fd.get("id")));
  revalidatePath("/goals");
}

export async function deleteGoal(fd: FormData) {
  const sb = await supabaseServer();
  await sb.from("goals").delete().eq("id", String(fd.get("id")));
  revalidatePath("/goals");
}

/** Manager: (re)calculate one month's KPI scorecard from Phorest. Takes 1 to 4 minutes. */
export async function calcKpis(fd: FormData) {
  const me = await getMe();
  const month = String(fd.get("month") ?? "");
  if (me?.role !== "manager" || !/^\d{4}-\d{2}$/.test(month)) return;
  const { runKpis } = await import("@/lib/kpis");
  await runKpis(month);
  revalidatePath("/goals");
}

/** Manager: counts one month of the year for "Your year, wrapped". The screen calls this once per missing month. */
export async function loadYearMonth(month: string): Promise<{ ok: boolean; error?: string }> {
  const me = await getMe();
  if (me?.role !== "manager") return { ok: false, error: "Only managers can do this." };
  if (!month.startsWith(`${YEAR}-`) || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return { ok: false, error: "That isn't a month we can load." };
  const { runKpis } = await import("@/lib/kpis");
  const r = await runKpis(month);
  return r.ok ? { ok: true } : { ok: false, error: r.error };
}

/** Manager: turns "Your year, wrapped" on or off for the team. Won't share a year with months missing. */
export async function shareWrapped(fd: FormData) {
  const me = await getMe();
  if (me?.role !== "manager") return;
  const db = supabaseAdmin();
  if (fd.get("on") === "1") {
    if ((await yearStatus()).missing.length) return;
    await db.from("settings").upsert({ key: wrappedLiveKey, value: new Date().toISOString() });
  } else {
    await db.from("settings").delete().eq("key", wrappedLiveKey);
  }
  revalidatePath("/goals");
  revalidatePath("/");
}

/** Manager: this person has worked their last day. Counts December again first, so their year is complete. */
export async function finishYear(fd: FormData) {
  const me = await getMe();
  const id = String(fd.get("staff_id") ?? "");
  if (me?.role !== "manager" || !/^[0-9a-f-]{36}$/i.test(id)) return;
  const { runKpis } = await import("@/lib/kpis");
  const r = await runKpis(`${YEAR}-12`);
  if (r.ok) await supabaseAdmin().from("settings").upsert({ key: yearDoneKey(id), value: new Date().toISOString() });
  revalidatePath("/goals");
  revalidatePath("/");
}
