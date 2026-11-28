import "server-only";
import webpush from "web-push";
import { supabaseAdmin } from "@/lib/supabase/server";

// The app makes its own VAPID key pair the first time it needs one and keeps it
// in the managers-only settings table, so no key has to be pasted anywhere.
let cached: { publicKey: string; privateKey: string } | null = null;
export async function vapid() {
  if (cached) return cached;
  const admin = supabaseAdmin();
  const { data } = await admin.from("settings").select("value").eq("key", "vapid_keys").maybeSingle();
  if (data?.value) cached = JSON.parse(data.value);
  else {
    const keys = webpush.generateVAPIDKeys();
    const { error } = await admin.from("settings").insert({ key: "vapid_keys", value: JSON.stringify(keys) });
    if (error) { // someone else made one at the same moment
      const { data: again } = await admin.from("settings").select("value").eq("key", "vapid_keys").single();
      cached = JSON.parse(again!.value);
    } else cached = keys;
  }
  return cached!;
}

type Who = { staffIds?: string[]; roles?: ("manager" | "stylist" | "support")[] };

/** Sends a notification; never throws (a failed ping must not break a form). */
export async function notify(who: Who, msg: { title: string; body: string; url: string }) {
  try {
    const admin = supabaseAdmin();
    let ids = who.staffIds ?? [];
    if (who.roles?.length) {
      const { data } = await admin.from("staff").select("id").in("role", who.roles).eq("active", true);
      ids = [...ids, ...(data ?? []).map((s) => s.id as string)];
    }
    if (!ids.length) return;
    const { data: subs } = await admin.from("push_subscriptions").select("endpoint, p256dh, auth").in("staff_id", [...new Set(ids)]);
    if (!subs?.length) return;
    const k = await vapid();
    webpush.setVapidDetails("mailto:noreply@tone-team-app.vercel.app", k.publicKey, k.privateKey);
    const payload = JSON.stringify(msg);
    await Promise.all(subs.map(async (s) => {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload);
      } catch (e) {
        const code = (e as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) await admin.from("push_subscriptions").delete().eq("endpoint", s.endpoint);
      }
    }));
  } catch {
    /* ignore */
  }
}
