import { revalidatePath } from "next/cache";
import Header from "@/components/Header";
import { getMe, supabaseServer } from "@/lib/supabase/server";
import { runSync } from "@/lib/sync";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import Icon from "@/components/Icon";
import { QUICK } from "@/lib/quickLinks";
import PushToggle from "@/components/PushToggle";
import SigninCode from "@/components/SigninCode";
import { viewAs } from "@/app/viewas-actions";
import { viewAsReturnId } from "@/lib/viewAs";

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
  await sb.auth.signOut({ scope: "local" });
  (await cookies()).delete("tone_viewas_back");
  redirect("/login");
}

const when = (t: string) =>
  new Date(t).toLocaleString("en-US", { timeZone: "America/Indiana/Indianapolis", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const me = await getMe();
  const isManager = me?.role === "manager";
  let last: { started_at: string; ok: boolean | null; step: string | null; detail: string | null } | null = null;
  let team: { id: string; first_name: string; last_name: string; role: string }[] = [];
  const previewing = !!(await viewAsReturnId());
  if (isManager && !previewing) {
    const { data } = await (await supabaseServer()).from("staff").select("id, first_name, last_name, role").eq("active", true).neq("id", me!.id).order("first_name");
    team = data ?? [];
  }
  if (isManager) {
    const sb = await supabaseServer();
    const { data } = await sb.from("sync_runs").select("started_at, ok, step, detail").order("id", { ascending: false }).limit(1).maybeSingle();
    last = data;
  }
  return (
    <>
      <Header title="More" sub="Forms and links" />
      <main>
        {sp.viewas === "backfailed" && <p className="warn">Switching back didn&apos;t work that time. Tap &quot;Back to …&quot; in the bar at the top again.</p>}
        <PushToggle />
        <div className="q" style={{ marginBottom: 16 }}>
          <a href="/announcements"><Icon name="megaphone" />Announcements</a>
          {QUICK.map((x) => <a key={x.slug} href={`/more/${x.slug}`}><Icon name={x.icon} />{x.label}</a>)}
        </div>
        {isManager && !previewing && (
          <section className="card">
            <p className="label">View as (managers only)</p>
            <p style={{ marginTop: 0 }}>See the app exactly the way a teammate does, without signing out. No email code needed. A bar at the top takes you back.</p>
            <form action={viewAs}>
              <select name="staff_id" required>{team.map((p) => <option key={p.id} value={p.id}>{p.first_name} {p.last_name} · {p.role}</option>)}</select>
              <button className="btn">View the app as them</button>
            </form>
            {sp.viewas === "failed" && <p className="warn">That didn&apos;t work. Check that they have an email on the team list.</p>}
            <p className="note">Anything you do while viewing as someone counts as them, so use Test Stylist for trying things out.</p>
          </section>
        )}
        {isManager && !previewing && <SigninCode team={team} />}
        {isManager && <a className="card" href="/more/report" style={{ display: "block" }}><b>Team check-in report</b><br /><small className="note">Who did each to-do (incl. Bloom answers) and who watched each huddle</small></a>}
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
