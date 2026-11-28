import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

// Keeps people signed in. Supabase sign-ins use a short-lived access token
// (about an hour) plus a long-lived refresh token. Pages can't write cookies,
// so without this the session quietly ran out and people had to log in again.
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  const sb = createServerClient("https://sswhsmaovavvltnbjwwx.supabase.co", (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "").trim(), {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, { ...options, maxAge: options?.maxAge ?? 60 * 60 * 24 * 400 }));
      },
    },
  });
  await sb.auth.getUser(); // refreshes the session cookie when needed
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|api/cron|favicon.ico|.*\\.(?:png|jpg|jpeg|svg|webp|ico|webmanifest)$).*)"],
};
