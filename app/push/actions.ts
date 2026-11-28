"use server";
import { getMe, supabaseServer } from "@/lib/supabase/server";
import { notify, vapid } from "@/lib/push";

export async function publicKey() {
  return (await vapid()).publicKey;
}
export async function saveSub(sub: { endpoint: string; keys: { p256dh: string; auth: string } }) {
  const me = await getMe();
  if (!me) return false;
  const sb = await supabaseServer();
  const { error } = await sb.from("push_subscriptions").upsert({ endpoint: sub.endpoint, staff_id: me.id, p256dh: sub.keys.p256dh, auth: sub.keys.auth });
  return !error;
}
export async function removeSub(endpoint: string) {
  const sb = await supabaseServer();
  await sb.from("push_subscriptions").delete().eq("endpoint", endpoint);
}
export async function testPush() {
  const me = await getMe();
  if (me) await notify({ staffIds: [me.id] }, { title: "Tone", body: "Notifications are on 🎉", url: "/more" });
}
