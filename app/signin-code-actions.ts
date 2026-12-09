"use server";
import { getMe, supabaseAdmin } from "@/lib/supabase/server";
import { createHash, randomInt } from "node:crypto";
import { viewAsReturnId } from "@/lib/viewAs";

const hashCode = (c: string) => createHash("sha256").update(`tone-signin:${c}`).digest("hex");

export type CodeState = { name?: string; code?: string; email?: string; error?: string; saved?: string };

/**
 * Manager makes a one-time sign-in code for a teammate WITHOUT sending an email
 * (Supabase's built-in mailer allows only a few emails an hour for the whole app; launch day 2026-12-01).
 * The code is shown only to the manager, works once, and expires like an emailed code.
 */
export async function makeSigninCode(_prev: CodeState, fd: FormData): Promise<CodeState> {
  const me = await getMe();
  if (me?.role !== "manager" || (await viewAsReturnId())) return { error: "Only a manager can do this." };
  const id = String(fd.get("staff_id") ?? "");
  const admin = supabaseAdmin();
  const { data: p } = await admin.from("staff").select("first_name, email").eq("id", id).eq("active", true).maybeSingle();
  if (!p?.email) return { error: "That person has no email on the team list." };
  // The app's own code (2026-12-09): Supabase's emailed-style codes kept showing "expired" for Ashleigh even
  // when typed within seconds. This code is checked by the app, then signs them in the same way View as does.
  // Stored hashed in settings for 30 minutes; one per person; works once.
  const { data: old } = await admin.from("settings").select("key, value").like("key", "signin:%");
  const stale = (old ?? []).filter((r) => { try { const v = JSON.parse(r.value); return v.id === id || v.exp < Date.now(); } catch { return true; } }).map((r) => r.key);
  if (stale.length) await admin.from("settings").delete().in("key", stale);
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  const { error } = await admin.from("settings").insert({ key: `signin:${hashCode(code)}`, value: JSON.stringify({ id, exp: Date.now() + 30 * 60_000 }) });
  if (error) return { error: "Couldn't make a code. Try again." };
  return { name: p.first_name as string, code, email: p.email as string };
}

/** Manager fixes a teammate's email on the team list (sign-in codes go to this address). */
export async function setStaffEmail(_prev: CodeState, fd: FormData): Promise<CodeState> {
  const me = await getMe();
  if (me?.role !== "manager" || (await viewAsReturnId())) return { error: "Only a manager can do this." };
  const id = String(fd.get("staff_id") ?? "");
  const email = String(fd.get("email") ?? "").trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { error: "That doesn't look like an email." };
  const admin = supabaseAdmin();
  const { data: cur } = await admin.from("staff").select("first_name, email").eq("id", id).maybeSingle();
  if (!cur) return { error: "Couldn't find that person." };
  if ((cur.email ?? "").toLowerCase() === email) return { saved: `${cur.first_name}'s email was already ${email}.` };
  // A new email is a new login, so let it link fresh on their next sign-in.
  const { data, error } = await admin.from("staff").update({ email, auth_user_id: null }).eq("id", id).select("first_name").maybeSingle();
  if (error || !data) return { error: "Couldn't save that email." };
  return { saved: `${data.first_name}'s email is now ${email}.` };
}

/** Teammate signs in with a code Kimber made (no email needed). Returns false if the code is wrong or old. */
export async function redeemManagerCode(code: string): Promise<boolean> {
  const admin = supabaseAdmin();
  const key = `signin:${hashCode(code)}`;
  const { data } = await admin.from("settings").select("value").eq("key", key).maybeSingle();
  if (!data) return false;
  await admin.from("settings").delete().eq("key", key); // works once
  let v: { id?: string; exp?: number } = {};
  try { v = JSON.parse(data.value); } catch { return false; }
  if (!v.id || !v.exp || v.exp < Date.now()) return false;
  const { signInAs } = await import("@/lib/viewAs");
  return (await signInAs(v.id)) || (await signInAs(v.id));
}
