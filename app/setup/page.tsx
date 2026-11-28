import type { Metadata } from "next";

export const metadata: Metadata = { title: "Set up Tone" };

// Public page (no sign-in needed) so Kimber can text the link to the team.
export default function Setup() {
  return (
    <main className="login" style={{ textAlign: "left", maxWidth: 520, margin: "0 auto" }}>
      <img src="/tone-logo.png" alt="Tone Salon" className="login-logo" />
      <h1 style={{ textAlign: "center" }}>Set up the Tone app</h1>
      <p style={{ textAlign: "center" }} className="note">About 2 minutes. Do this on your own phone.</p>

      <div className="label">1. Add Tone to your home screen</div>
      <div className="card">
        <b>iPhone (use Safari)</b>
        <ol style={{ margin: "6px 0 12px", paddingLeft: 20 }}>
          <li>Open <b>tone-team-app.vercel.app</b> in Safari.</li>
          <li>Tap the <b>Share</b> button (square with an arrow).</li>
          <li>Scroll down and tap <b>Add to Home Screen</b>, then <b>Add</b>.</li>
        </ol>
        <b>Android (use Chrome)</b>
        <ol style={{ margin: "6px 0 0", paddingLeft: 20 }}>
          <li>Open <b>tone-team-app.vercel.app</b> in Chrome.</li>
          <li>Tap the <b>⋮</b> menu, then <b>Add to Home screen</b> (or <b>Install app</b>).</li>
        </ol>
      </div>

      <div className="label">2. Sign in</div>
      <div className="card">
        <ol style={{ margin: 0, paddingLeft: 20 }}>
          <li>Open Tone <b>from the new home-screen icon</b> (not from Safari).</li>
          <li>Type your email and tap <b>Email me a sign-in code</b>.</li>
          <li>Check your email (and spam) for a code from “Tone Salon”. Type it into the app.</li>
        </ol>
        <p className="note" style={{ margin: "8px 0 0" }}>You stay signed in after this. Use the email Kimber has on file for you.</p>
      </div>

      <div className="label">3. Turn on notifications</div>
      <div className="card">
        <ol style={{ margin: 0, paddingLeft: 20 }}>
          <li>In Tone, tap <b>More</b>.</li>
          <li>Tap <b>Turn on notifications</b>, then <b>Allow</b>.</li>
          <li>You&apos;ll get a test notification right away.</li>
        </ol>
        <p className="note" style={{ margin: "8px 0 0" }}>You&apos;ll hear about time off answers and when your extensions arrive.</p>
      </div>

      <div className="label">Stuck?</div>
      <div className="card"><p style={{ margin: 0 }}>Tell Kimber what screen you&apos;re on. A screenshot helps.</p></div>
      <a className="btn" href="/" style={{ textAlign: "center", textDecoration: "none", marginTop: 18 }}>Open Tone</a>
    </main>
  );
}
