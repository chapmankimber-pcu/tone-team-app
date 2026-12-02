import { NextResponse, type NextRequest } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";
import { linkStaff } from "@/lib/linkStaff";

export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  if (!code) return NextResponse.redirect(new URL("/login", url));
  const sb = await supabaseServer();
  const { data, error } = await sb.auth.exchangeCodeForSession(code);
  if (error || !data.user?.email) return NextResponse.redirect(new URL("/login", url));
  if (!(await linkStaff(data.user.id, data.user.email))) {
    await sb.auth.signOut({ scope: "local" });
    return NextResponse.redirect(new URL("/login?e=notteam", url));
  }
  return NextResponse.redirect(new URL("/", url));
}
