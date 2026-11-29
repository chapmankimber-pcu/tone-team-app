import "server-only";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { cache } from "react";

// Read env at runtime. A plain `process.env.NEXT_PUBLIC_X` is baked in at build
// time, and Vercel "Secret" variables aren't visible to the build.
function env(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing env var ${name}`);
  return v.trim();
}

// The project URL is public (it ships to every browser), so keep it in code.
const SUPABASE_URL = "https://sswhsmaovavvltnbjwwx.supabase.co";

/** Supabase client acting as the signed-in person (row level security applies). */
export async function supabaseServer() {
  const store = await cookies();
  return createServerClient(SUPABASE_URL, env("NEXT_PUBLIC_SUPABASE_ANON_KEY"), {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          list.forEach(({ name, value, options }) => store.set(name, value, options));
        } catch {
          // Called from a Server Component: cookies are read-only there, which is fine.
        }
      },
    },
  });
}

/** Admin client for the nightly sync only. Never import this into a page. */
export function supabaseAdmin() {
  return createClient(SUPABASE_URL, env("SUPABASE_SERVICE_ROLE_KEY"), {
    auth: { persistSession: false },
  });
}

export type Me = {
  id: string;
  first_name: string;
  last_name: string;
  role: "manager" | "stylist" | "support";
  is_trainer: boolean;
};

/** The signed-in staff member, or null if not signed in / not on the team list. */
// cache(): the layout and the page both ask "who is signed in?"; this answers once per request
// instead of twice (each answer is a round trip to Supabase).
export const getMe = cache(async function getMe(): Promise<Me | null> {
  const sb = await supabaseServer();
  const { data: auth } = await sb.auth.getUser();
  if (!auth.user) return null;
  const { data } = await sb
    .from("staff")
    .select("id, first_name, last_name, role, is_trainer")
    .eq("auth_user_id", auth.user.id)
    .eq("active", true)
    .maybeSingle();
  return (data as Me) ?? null;
});
