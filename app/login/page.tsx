import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { supabaseAdmin, supabaseServer } from "@/lib/supabase/server";
import { linkStaff } from "@/lib/linkStaff";
import { redeemManagerCode } from "@/app/signin-code-actions";

async function sendLink(form: FormData) {
  "use server";
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  if (!email) redirect("/login?e=1");
  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host")}`;
  // Only email people on the team list: a typo would bounce and use up the few code emails we get per hour.
  const { data: onTeam } = await supabaseAdmin().from("staff").select("id").ilike("email", email).eq("active", true).maybeSingle();
  if (!onTeam) redirect("/login?e=notteam");
  const sb = await supabaseServer();
  // shouldCreateUser stays true so first-timers can sign in; linkStaff only
  // lets them in if their email is on the team list.
  const { error } = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: `${origin}/auth/callback` } });
  // Supabase's built-in mailer only sends a few emails an hour for the whole app; say so instead of pretending it sent.
  if (error) redirect(`/login?e=${error.status === 429 || /rate|limit|seconds/i.test(error.message) ? "limit" : "send"}`);
  redirect(`/login?sent=1&email=${encodeURIComponent(email)}`);
}

// Code from Kimber (More > Sign-in code for a teammate): checked by the app itself, no email involved.
async function kimberCode(form: FormData) {
  "use server";
  const token = String(form.get("code") ?? "").replace(/\D/g, "");
  if (token.length !== 6 || !(await redeemManagerCode(token))) redirect("/login?k=1&e=kcode");
  redirect("/");
}

// Typing the code keeps you inside the home-screen app. Tapping the email link
// on iPhone opens Safari instead, which has its own separate sign-in.
async function verifyCode(form: FormData) {
  "use server";
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const token = String(form.get("code") ?? "").replace(/\D/g, "");
  const back = `/login?sent=1&email=${encodeURIComponent(email)}`;
  if (!email || token.length < 6) redirect(`${back}&e=code`);
  const sb = await supabaseServer();
  // First-time sign-ins get Supabase's "confirm signup" email, whose code can need a different type.
  // Try the usual type first, then the others, before saying the code didn't work (launch day 2026-12-01).
  let { data, error } = await sb.auth.verifyOtp({ email, token, type: "email" });
  for (const type of ["signup", "magiclink"] as const) {
    if (!error && data.user) break;
    ({ data, error } = await sb.auth.verifyOtp({ email, token, type }));
  }
  // Supabase says "expired or is invalid" for ANY wrong code, so don't call it expired (2026-12-09).
  if (error || !data.user?.email) redirect(`${back}&e=code`);
  if (!(await linkStaff(data.user.id, data.user.email))) {
    await sb.auth.signOut({ scope: "local" });
    redirect("/login?e=notteam");
  }
  redirect("/");
}

export default async function Login({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  return (
    <main className="login">
      <img src="/tone-logo.png" alt="Tone Salon" className="login-logo" />
      <h1>Welcome to Tone</h1>
      {sp.k ? (
        <form action={kimberCode} className="card">
          <p style={{ marginTop: 0 }}>Type the 6-digit code Kimber gave you.</p>
          <label htmlFor="kc">Code from Kimber</label>
          <input id="kc" name="code" inputMode="numeric" autoComplete="off" required />
          <button className="btn">Sign in</button>
          {sp.e === "kcode" && <p className="warn">That code didn&apos;t work. Codes from Kimber work once, for 30 minutes. Ask for a new one.</p>}
          <p className="note" style={{ marginBottom: 0 }}><a href="/login">Back to email sign-in</a></p>
        </form>
      ) : sp.sent ? (
        <form action={verifyCode} className="card">
          <p style={{ marginTop: 0 }}>{sp.email ? "We emailed you a sign-in code. Type it here." : "Type your email and the code from your email."}{sp.email && <> <b>Don&apos;t tap any link in the email</b>, because that uses up the code.</>}</p>
          {sp.email ? <input type="hidden" name="email" value={sp.email} /> : (
            <>
              <label htmlFor="em">Your email</label>
              <input id="em" name="email" type="email" autoComplete="email" required />
            </>
          )}
          <label htmlFor="code">Code from the email</label>
          <input id="code" name="code" inputMode="numeric" autoComplete="one-time-code" required />
          <button className="btn">Sign in</button>
          {sp.e === "code" && <p className="warn">That code didn&apos;t work. Each code works once, and only the newest email&apos;s code counts. If it keeps failing, ask Kimber for a code and tap &quot;I have a code from Kimber.&quot;</p>}
          {sp.e === "expired" && <p className="warn">That code has expired or was already used. Send a new one and use the newest email.</p>}
          <p className="note" style={{ marginBottom: 0 }}>You stay signed in on this phone after this. <a href="/login">Send a new code</a></p>
        </form>
      ) : (
        <form action={sendLink} className="card">
          <label htmlFor="email">Your email</label>
          <input id="email" name="email" type="email" autoComplete="email" required />
          <button className="btn">Email me a sign-in code</button>
          {sp.e === "limit" && <p className="warn">Too many sign-in codes were sent in the last hour, so no new email went out. Try again in a little while. If an earlier code email arrived, try that code.</p>}
          {sp.e === "send" && <p className="warn">The code email didn&apos;t send. Try again in a minute.</p>}
          {sp.e === "notteam" && <p className="warn">That email isn&apos;t on the Tone team list, so no code was sent. Check for a typo, or ask Kimber to check the email she has for you.</p>}
          <p className="note" style={{ marginBottom: 0 }}><a href="/login?k=1">I have a code from Kimber</a></p>
        </form>
      )}
    </main>
  );
}
