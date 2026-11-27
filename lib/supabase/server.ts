import "server-only";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";

/** Supabase client acting as the signed-in person (row level security applies). */
export async function supabaseServer() {
  const store = await cookies();
  return createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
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
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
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
export async function getMe(): Promise<Me | null> {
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
}
