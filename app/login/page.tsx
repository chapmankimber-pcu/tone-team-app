import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { supabaseServer } from "@/lib/supabase/server";

async function sendLink(form: FormData) {
  "use server";
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  if (!email) redirect("/login?e=1");
  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host")}`;
  const sb = await supabaseServer();
  // shouldCreateUser stays true so first-timers can sign in; the callback only
  // lets them in if their email is on the team list.
  await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: `${origin}/auth/callback` } });
  redirect("/login?sent=1");
}

export default async function Login({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  return (
    <main className="login">
      <img src="/tone-logo.png" alt="Tone Salon" className="login-logo" />
      <h1>Welcome to Tone</h1>
      {sp.sent ? (
        <p>Check your email for a sign-in link. You can close this tab.</p>
      ) : (
        <form action={sendLink} className="card">
          <label htmlFor="email">Your email</label>
          <input id="email" name="email" type="email" autoComplete="email" required />
          <button className="btn">Email me a sign-in link</button>
          {sp.e === "notteam" && <p className="warn">That email isn&apos;t on the Tone team list. Ask Kimber to add you.</p>}
        </form>
      )}
    </main>
  );
}
