import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getMe } from "@/lib/supabase/server";
import { authUrl, APP_URL } from "@/lib/google";

/** Manager taps "Connect Google Drive": send them to Google's sign-in. */
export async function GET() {
  const me = await getMe();
  if (me?.role !== "manager") return NextResponse.redirect(`${APP_URL}/more/social`);
  const state = crypto.randomUUID();
  (await cookies()).set("g_state", state, { httpOnly: true, secure: true, sameSite: "lax", maxAge: 600, path: "/" });
  try {
    return NextResponse.redirect(await authUrl(state));
  } catch {
    return NextResponse.redirect(`${APP_URL}/more/social/manage?drive=noclient`);
  }
}
