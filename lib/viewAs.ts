import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { supabaseAdmin, supabaseServer } from "@/lib/supabase/server";
import { linkStaff } from "@/lib/linkStaff";

// "View as": a manager signs in as a teammate without any email, and gets back
// with a signed cookie that remembers who they really are. It lasts 30 days: a 12-hour cookie
// expired overnight and left Kimber stuck as Jalayna with no way back (2026-12-02).
const COOKIE = "tone_viewas_back";
const HOURS = 24 * 30;

const key = () => (process.env.SUPABASE_SERVICE_ROLE_KEY ?? "").trim();
const sign = (v: string) => createHmac("sha256", key()).update(`viewas:${v}`).digest("hex");

/** The real manager's staff id while viewing as someone else, else null. */
export async function viewAsReturnId(): Promise<string | null> {
  const raw = (await cookies()).get(COOKIE)?.value;
  if (!raw) return null;
  const [id, exp, sig] = raw.split(".");
  if (!id || !exp || !sig || Number(exp) < Date.now()) return null;
  const want = Buffer.from(sign(`${id}.${exp}`));
  const got = Buffer.from(sig);
  return want.length === got.length && timingSafeEqual(want, got) ? id : null;
}

/** Signs the browser in as this staff member. Uses an admin one-time link, so nothing is emailed. */
export async function signInAs(staffId: string): Promise<boolean> {
  const admin = supabaseAdmin();
  const { data: p } = await admin.from("staff").select("email").eq("id", staffId).eq("active", true).maybeSingle();
  if (!p?.email) return false;
  let { data, error } = await admin.auth.admin.generateLink({ type: "magiclink", email: p.email });
  if (error || !data.properties?.hashed_token) return false;
  // A teammate who has never signed in has an unconfirmed account, and its one-time link
  // won't sign in (seen 2026-11-29 with Lauren). Confirm the account, then make a fresh link.
  if (data.user && !data.user.email_confirmed_at) {
    await admin.auth.admin.updateUserById(data.user.id, { email_confirm: true });
    ({ data, error } = await admin.auth.admin.generateLink({ type: "magiclink", email: p.email }));
    if (error || !data.properties?.hashed_token) return false;
  }
  const sb = await supabaseServer();
  let { data: v, error: e2 } = await sb.auth.verifyOtp({ token_hash: data.properties.hashed_token, type: "magiclink" });
  if (e2 || !v.user?.email) ({ data: v, error: e2 } = await sb.auth.verifyOtp({ token_hash: data.properties.hashed_token, type: "email" }));
  if (e2 || !v.user?.email) return false;
  return linkStaff(v.user.id, v.user.email);
}

export async function startViewAs(realManagerId: string, targetId: string): Promise<boolean> {
  if (!(await signInAs(targetId))) return false;
  const exp = String(Date.now() + HOURS * 3600_000);
  (await cookies()).set(COOKIE, `${realManagerId}.${exp}.${sign(`${realManagerId}.${exp}`)}`, {
    httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: HOURS * 3600,
  });
  return true;
}

/**
 * "ok" = back as the manager. "already" = there was nothing to switch back from (e.g. a second tap
 * after the first one already worked), so leave whoever is signed in alone. "failed" = couldn't restore.
 */
export async function endViewAs(): Promise<"ok" | "already" | "failed"> {
  const id = await viewAsReturnId();
  if (!id) return "already";
  // Try twice before giving up; only then clear the cookie.
  const ok = (await signInAs(id)) || (await signInAs(id));
  if (ok) (await cookies()).delete(COOKIE);
  return ok ? "ok" : "failed";
}
