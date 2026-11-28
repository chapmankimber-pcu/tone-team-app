import type { Metadata } from "next";

export const metadata: Metadata = { title: "Privacy · Tone Team App" };

// Public page. Google asks for one before the Drive connection can be published.
export default function Privacy() {
  return (
    <main className="login" style={{ textAlign: "left", maxWidth: 620, margin: "0 auto" }}>
      <img src="/tone-logo.png" alt="Tone Salon" className="login-logo" />
      <h1>Privacy policy</h1>
      <p className="note">Tone Team App · Updated November 28, 2026</p>
      <div className="card">
        <p style={{ marginTop: 0 }}>The Tone Team App is a private app for the team of Tone Salon (Kimber Chapman LLC). Only team members the salon adds can sign in.</p>
        <b>What the app stores</b>
        <p>Team members&apos; names, work email addresses and role; salon goals and daily sales totals per team member; requests and lists the team enters (like time off and supplies); and notes added to shared work photos.</p>
        <b>Google Drive</b>
        <p>The salon connects its own Google account so team members can share photos and videos of their work. The app only asks for access to files it creates (Google&apos;s &quot;drive.file&quot; permission). It cannot see any other files in that Drive. Shared photos and videos go into a &quot;Tone Team Photos&quot; folder in the salon&apos;s Drive and are used for the salon&apos;s social media, only when the guest has said yes.</p>
        <b>What we don&apos;t do</b>
        <p>We don&apos;t sell or share data with advertisers, and we don&apos;t use Google data for anything except saving the team&apos;s shared work to the salon&apos;s Drive.</p>
        <b>Removing data</b>
        <p style={{ marginBottom: 0 }}>Ask the salon owner to remove anything you shared or your account. The salon can disconnect Google Drive at any time from its Google account settings.</p>
      </div>
    </main>
  );
}
