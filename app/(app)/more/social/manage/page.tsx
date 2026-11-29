import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import Header from "@/components/Header";
import Back from "@/components/Back";
import { getMe, supabaseServer } from "@/lib/supabase/server";
import { cleanId, driveStatus, setSetting, REDIRECT } from "@/lib/google";
import { KINDS } from "@/lib/social";
import { LEADERSHIP_IDEAS } from "@/lib/leadershipIdeas";

const ROLES = [["stylist", "Stylists"], ["support", "Front desk"], ["manager", "Managers"]] as const;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

async function mustManage() {
  const me = await getMe();
  if (me?.role !== "manager") throw new Error("Managers only");
}
async function saveClient(fd: FormData) {
  "use server";
  await mustManage();
  const id = cleanId(String(fd.get("client_id") ?? ""));
  const secret = String(fd.get("client_secret") ?? "").trim();
  if (!id.endsWith(".apps.googleusercontent.com") || secret.length < 10) redirect("/more/social/manage?drive=badclient#drive");
  await setSetting("google_client", JSON.stringify({ id, secret }));
  redirect("/more/social/manage?drive=saved#drive");
}
async function saveGoal(fd: FormData) {
  "use server";
  await mustManage();
  const n = (k: string) => Math.max(0, Math.min(14, Number(fd.get(k)) || 0));
  const sb = await supabaseServer();
  await sb.from("social_goals").upsert({ role: String(fd.get("role")), feed_per_week: n("feed"), story_days_per_week: n("story"), shares_per_week: n("shares"), note: String(fd.get("note") ?? "").trim() || null });
  revalidatePath("/more/social/manage");
}
function ideaFields(fd: FormData) {
  return {
    idea: String(fd.get("idea") ?? "").trim(),
    how: String(fd.get("how") ?? "").trim() || null,
    kind: (KINDS as readonly string[]).includes(String(fd.get("kind"))) ? String(fd.get("kind")) : "Post",
    roles: fd.getAll("roles").map(String).filter((r) => ["stylist", "support", "manager"].includes(r)),
    months: fd.getAll("months").map(Number).filter((m) => m >= 1 && m <= 12),
  };
}
async function saveIdea(fd: FormData) {
  "use server";
  await mustManage();
  const f = ideaFields(fd);
  if (!f.idea || !f.roles.length) return;
  const row = { ...f, months: f.months.length ? f.months : null };
  const sb = await supabaseServer();
  const id = String(fd.get("id") ?? "");
  if (id) await sb.from("social_ideas").update(row).eq("id", id);
  else await sb.from("social_ideas").insert(row);
  revalidatePath("/more/social/manage");
}
async function toggleIdea(fd: FormData) {
  "use server";
  await mustManage();
  const sb = await supabaseServer();
  await sb.from("social_ideas").update({ active: fd.get("on") === "1" }).eq("id", String(fd.get("id")));
  revalidatePath("/more/social/manage");
}

async function loadLeadership() {
  "use server";
  await mustManage();
  const sb = await supabaseServer();
  const { data: have } = await sb.from("social_ideas").select("id").eq("idea", LEADERSHIP_IDEAS[1].idea).limit(1);
  if (have?.length) return; // already loaded
  const { data: shared } = await sb.from("social_ideas").select("id, roles").contains("roles", ["manager"]);
  for (const x of shared ?? []) {
    if (x.roles.length > 1) await sb.from("social_ideas").update({ roles: x.roles.filter((r: string) => r !== "manager") }).eq("id", x.id);
  }
  await sb.from("social_ideas").delete().eq("roles", "{manager}").in("idea", ["Why I started Tone", "We're hiring / grow with us", "Team win of the week"]);
  await sb.from("social_ideas").insert(LEADERSHIP_IDEAS.map((x) => ({ ...x, roles: ["manager"] })));
  revalidatePath("/more/social/manage");
  revalidatePath("/more/social");
}

type Idea = { id?: string; idea?: string; how?: string | null; kind?: string; roles?: string[]; months?: number[] | null };
function IdeaForm({ x, label }: { x: Idea; label: string }) {
  return (
    <form action={saveIdea}>
      {x.id && <input type="hidden" name="id" value={x.id} />}
      <label>Idea</label>
      <input name="idea" defaultValue={x.idea} required />
      <label>How to shoot it (optional)</label>
      <input name="how" defaultValue={x.how ?? ""} />
      <label>Type</label>
      <select name="kind" defaultValue={x.kind ?? "Post"}>{KINDS.map((k) => <option key={k}>{k}</option>)}</select>
      <label>Who sees it</label>
      <div className="checks">{ROLES.map(([r, l]) => <label key={r}><input type="checkbox" name="roles" value={r} defaultChecked={x.roles ? x.roles.includes(r) : r !== "support"} /> {l}</label>)}</div>
      <label>Months (none checked = all year)</label>
      <div className="checks">{MONTHS.map((m, i) => <label key={m}><input type="checkbox" name="months" value={i + 1} defaultChecked={!!x.months?.includes(i + 1)} /> {m}</label>)}</div>
      <button className="btn">{label}</button>
    </form>
  );
}

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const me = await getMe();
  if (me?.role !== "manager") redirect("/more/social");
  const sp = await searchParams;
  const sb = await supabaseServer();
  const [drive, { data: goals }, { data: ideas }] = await Promise.all([
    driveStatus(),
    sb.from("social_goals").select("*"),
    sb.from("social_ideas").select("id, idea, how, kind, roles, months, active").order("active", { ascending: false }).order("created_at"),
  ]);
  const flash = sp.drive === "ok" ? "Connected! New shares will go to the Tone Team Photos folder in that Drive."
    : sp.drive === "badclient" ? "That doesn't look right. The Client ID ends in .apps.googleusercontent.com."
    : sp.drive === "saved" ? "Key saved. Now tap Connect Google Drive below."
    : sp.drive === "noclient" ? "Paste the Client ID and secret first."
    : sp.drive ? `Didn't connect: ${sp.drive}` : null;
  return (
    <>
      <Header title="Social settings" sub="Ideas, posting goals and Drive" />
      <main>
        <Back href="/more/social" label="Social" />

        <div className="label" id="drive">Google Drive</div>
        <div className="card">
          {flash && <p className={sp.drive === "ok" || sp.drive === "saved" ? "okmsg" : "warn"} style={{ marginTop: 0 }}>{flash}</p>}
          {drive.connected && drive.expired && <p className="warn" style={{ marginTop: 0 }}><b>Google ended the connection</b> (it does this about every 7 days while the Google app is in Testing). Tap <b>Reconnect</b> below and sign in as info@.</p>}
          {drive.connected
            ? <p style={{ marginTop: 0 }}>Connected to <b>{drive.email ?? "a Google account"}</b>. Uploads go to the <b>Tone Team Photos</b> folder, sorted by month, then person.</p>
            : <p style={{ marginTop: 0 }}>Not connected yet. Shares can&apos;t upload until this is done.</p>}
          <details open={!drive.connected}>
            <summary className="note" style={{ margin: 0 }}>{drive.hasClient ? "Change the Google key" : "Paste the Google key"}</summary>
            <form action={saveClient}>
              <label htmlFor="ci">Client ID</label>
              <input id="ci" name="client_id" defaultValue={drive.clientId ?? ""} placeholder="…apps.googleusercontent.com" autoCapitalize="none" autoCorrect="off" required />
              <label htmlFor="cs">Client secret</label>
              <input id="cs" name="client_secret" type="password" autoComplete="off" required />
              <button className="btn">Save key</button>
            </form>
            <p className="note">Redirect URI to use in Google Cloud: <code>{REDIRECT}</code></p>
          </details>
          {drive.hasClient && <a className="btn ghost" href="/api/google/connect">{drive.connected ? "Reconnect" : "Connect Google Drive"}</a>}
          <p className="note">Sign in to Google as info@kimberchapman.com when it asks.</p>
        </div>

        <div className="label">Posting goals (per week)</div>
        {ROLES.map(([r, l]) => {
          const g = goals?.find((x) => x.role === r);
          return (
            <form action={saveGoal} className="card" key={r} style={{ marginBottom: 10 }}>
              <input type="hidden" name="role" value={r} />
              <b>{l}</b>
              <div className="row3">
                <div><label>Feed posts</label><input type="number" name="feed" min={0} max={14} defaultValue={g?.feed_per_week ?? 0} /></div>
                <div><label>Story days</label><input type="number" name="story" min={0} max={7} defaultValue={g?.story_days_per_week ?? 0} /></div>
                <div><label>Shares</label><input type="number" name="shares" min={0} max={14} defaultValue={g?.shares_per_week ?? 0} /></div>
              </div>
              <label>Note they see</label>
              <textarea name="note" rows={2} defaultValue={g?.note ?? ""} />
              <button className="minibtn dark">Save {l.toLowerCase()}</button>
            </form>
          );
        })}
        <p className="note">0 hides that goal for that role.</p>

        {!(ideas ?? []).some((i) => i.idea === LEADERSHIP_IDEAS[1].idea) && (
          <form action={loadLeadership} className="card" style={{ marginTop: 16 }}>
            <b>Leadership ideas for managers</b>
            <p style={{ margin: "6px 0 0" }}>Adds {LEADERSHIP_IDEAS.length} leadership-focused ideas for managers and takes the stylist and front desk ideas out of the manager view. Stylists and the front desk see no change.</p>
            <button className="btn">Load leadership ideas</button>
          </form>
        )}

        <div className="label">Post ideas ({ideas?.filter((i) => i.active).length ?? 0} on)</div>
        <div className="card">
          <details><summary><b>+ Add an idea</b></summary><IdeaForm x={{}} label="Add idea" /></details>
        </div>
        <div className="card" style={{ marginTop: 10 }}>
          {(ideas ?? []).map((x) => (
            <div className={`li ${x.active ? "" : "off"}`} key={x.id}>
              <span className="tx">
                <b>{x.idea}</b>
                <small>{x.kind} · {x.roles.map((r: string) => ROLES.find(([k]) => k === r)?.[1]).join(", ")}{x.months ? ` · ${x.months.map((m: number) => MONTHS[m - 1]).join(", ")}` : ""}</small>
                <details><summary className="linkbtn">Edit</summary><IdeaForm x={x} label="Save idea" /></details>
              </span>
              <form action={toggleIdea}>
                <input type="hidden" name="id" value={x.id} />
                <input type="hidden" name="on" value={x.active ? "0" : "1"} />
                <button className="minibtn" style={{ margin: 0 }}>{x.active ? "Turn off" : "Turn on"}</button>
              </form>
            </div>
          ))}
        </div>
      </main>
    </>
  );
}
