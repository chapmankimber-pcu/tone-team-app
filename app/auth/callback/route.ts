import { NextResponse, type NextRequest } from "next/server";
import { supabaseServer, supabaseAdmin } from "@/lib/supabase/server";

export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  if (!code) return NextResponse.redirect(new URL("/login", url));
  const sb = await supabaseServer();
  const { data, error } = await sb.auth.exchangeCodeForSession(code);
  if (error || !data.user?.email) return NextResponse.redirect(new URL("/login", url));

  // Link this login to their row on the team list (matched by email).
  const admin = supabaseAdmin();
  const { data: staff } = await admin
    .from("staff")
    .select("id, auth_user_id")
    .ilike("email", data.user.email)
    .eq("active", true)
    .maybeSingle();
  if (!staff) {
    await sb.auth.signOut();
    return NextResponse.redirect(new URL("/login?e=notteam", url));
  }
  if (!staff.auth_user_id) await admin.from("staff").update({ auth_user_id: data.user.id }).eq("id", staff.id);
  return NextResponse.redirect(new URL("/", url));
}
