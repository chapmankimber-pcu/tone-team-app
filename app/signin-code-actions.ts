"use server";
import { getMe, supabaseAdmin } from "@/lib/supabase/server";
import { viewAsReturnId } from "@/lib/viewAs";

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
  let { data, error } = await admin.auth.admin.generateLink({ type: "magiclink", email: p.email });
  if (!error && data.user && !data.user.email_confirmed_at) {
    await admin.auth.admin.updateUserById(data.user.id, { email_confirm: true });
    ({ data, error } = await admin.auth.admin.generateLink({ type: "magiclink", email: p.email }));
  }
  const code = data?.properties?.email_otp;
  if (error || !code) return { error: "Couldn't make a code. Try again in a minute." };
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
