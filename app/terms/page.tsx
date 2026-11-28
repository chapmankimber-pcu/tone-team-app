import type { Metadata } from "next";

export const metadata: Metadata = { title: "Terms · Tone Team App" };

export default function Terms() {
  return (
    <main className="login" style={{ textAlign: "left", maxWidth: 620, margin: "0 auto" }}>
      <img src="/tone-logo.png" alt="Tone Salon" className="login-logo" />
      <h1>Terms of use</h1>
      <p className="note">Tone Team App · Updated November 28, 2026</p>
      <div className="card">
        <p style={{ marginTop: 0 }}>The Tone Team App is for the team of Tone Salon (Kimber Chapman LLC) only. By signing in you agree to use it for salon work and to keep what you see in it (guest names, numbers and team information) private.</p>
        <p>Only share photos or videos of a guest when that guest has said yes. Shared work may be posted on Tone Salon&apos;s social media.</p>
        <p style={{ marginBottom: 0 }}>The salon may change or remove the app or anyone&apos;s access at any time. Questions go to the salon owner.</p>
      </div>
    </main>
  );
}
