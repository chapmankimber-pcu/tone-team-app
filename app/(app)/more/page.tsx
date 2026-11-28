import { revalidatePath } from "next/cache";
import Header from "@/components/Header";
import { getMe, supabaseServer } from "@/lib/supabase/server";
import { runSync } from "@/lib/sync";
import { redirect } from "next/navigation";
import Icon from "@/components/Icon";
import { QUICK } from "@/lib/quickLinks";
import PushToggle from "@/components/PushToggle";

export const maxDuration = 300; // "Sync now" waits for the Phorest export

async function syncNow(formData: FormData) {
  "use server";
  const me = await getMe();
  if (me?.role !== "manager") return;
  await runSync(formData.get("days") === "30" ? 30 : 3);
  revalidatePath("/more");
}

async function signOut() {
  "use server";
  const sb = await supabaseServer();
  await sb.auth.signOut();
  redirect("/login");
}

const when = (t: string) =>
  new Date(t).toLocaleString("en-US", { timeZone: "America/Indiana/Indianapolis", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

export default async function Page() {
  const me = await getMe();
  const isManager = me?.role === "manager";
  let last: { started_at: string; ok: boolean | null; step: string | null; detail: string | null } | null = null;
  if (isManager) {
    const sb = await supabaseServer();
    const { data } = await sb.from("sync_runs").select("started_at, ok, step, detail").order("id", { ascending: false }).limit(1).maybeSingle();
    last = data;
  }
  return (
    <>
      <Header title="More" sub="Forms and links" />
      <main>
        <PushToggle />
        <div className="q" style={{ marginBottom: 16 }}>
          {QUICK.map((x) => <a key={x.slug} href={`/more/${x.slug}`}><Icon name={x.icon} />{x.label}</a>)}
          <a href="/announcements">📣 Announcements</a>
        </div>
        {isManager && (
          <section className="card">
            <p className="label">Phorest sync (managers only)</p>
            <p>
              {last
                ? last.ok
                  ? `Last sync ${when(last.started_at)}: worked.`
                  : last.ok === false
                    ? `Last sync ${when(last.started_at)} stopped at "${last.step}": ${last.detail}`
                    : `A sync started ${when(last.started_at)} and is still running (or timed out).`
                : "No sync has run yet."}
            </p>
            <form action={syncNow}>
              <button className="btn" name="days" value="3">Sync now (last 3 days)</button>
              <button className="btn" name="days" value="30">Sync last 30 days</button>
            </form>
            <p className="note">Takes 1 to 3 minutes. Keep this screen open until it finishes.</p>
          </section>
        )}
        <form action={signOut} style={{ marginTop: 24 }}>
          <p className="note" style={{ margin: "0 0 4px" }}>Signed in as {me?.first_name} {me?.last_name}</p>
          <button className="minibtn">Sign out</button>
        </form>
      </main>
    </>
  );
}
