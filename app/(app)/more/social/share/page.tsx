import Header from "@/components/Header";
import Back from "@/components/Back";
import ShareForm from "@/components/ShareForm";
import { getMe } from "@/lib/supabase/server";
import { listServices } from "@/lib/phorest";
import { driveStatus } from "@/lib/google";

export const maxDuration = 60; // making Drive folders + upload addresses

export default async function Page() {
  const me = await getMe();
  const [services, drive] = await Promise.all([listServices().then((s) => [...new Set(s.map((x) => x.name))].sort()).catch(() => []), driveStatus()]);
  return (
    <>
      <Header title="Share my work" sub="Photos and short videos for Tone's social media" />
      <main>
        <Back href="/more/social" label="Social" />
        {drive.connected && drive.expired && (
          <p className="warn" style={{ marginTop: 0 }}>Google Drive needs a quick reconnect, so shares may not upload right now.{me?.role === "manager" ? <> <a href="/more/social/manage#drive">Reconnect now</a></> : " Kimber has been notified."}</p>
        )}
        {drive.connected ? <ShareForm services={services} /> : (
          <div className="card">
            <p style={{ marginTop: 0 }}><b>Almost ready.</b> The salon&apos;s Google Drive isn&apos;t connected yet, so uploads can&apos;t go anywhere.</p>
            {me?.role === "manager"
              ? <a className="btn" href="/more/social/manage#drive">Set up Google Drive</a>
              : <p className="note" style={{ marginBottom: 0 }}>Kimber is setting this up. Check back soon.</p>}
          </div>
        )}
      </main>
    </>
  );
}
