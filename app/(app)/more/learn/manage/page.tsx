import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import Header from "@/components/Header";
import Back from "@/components/Back";
import { getMe, supabaseServer } from "@/lib/supabase/server";
import { KIND_LABEL, OUTSIDE_SECTION, OUTSIDE_SUBMIT, type Enrollment, type Kind, type Module } from "@/lib/learn";

const s = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const KINDS = Object.keys(KIND_LABEL) as Kind[];

async function guard() {
  const me = await getMe();
  if (me?.role !== "manager") redirect("/more/learn");
  return supabaseServer();
}
const done = (hash: string) => { revalidatePath("/more/learn", "layout"); redirect(`/more/learn/manage?saved=1#${hash}`); };

async function saveEnrollment(fd: FormData) {
  "use server";
  const sb = await guard();
  const row = {
    staff_id: s(fd, "staff_id"), track_id: s(fd, "track_id"), started_on: s(fd, "started_on") || undefined,
    mentor_ids: fd.getAll("mentor_ids").map(String).filter((x) => /^[0-9a-f-]{36}$/.test(x)), notion_url: s(fd, "notion_url") || null, status: s(fd, "status") || "active",
  };
  const id = s(fd, "id");
  if (id) await sb.from("learn_enrollments").update(row).eq("id", id);
  else if (row.staff_id && row.track_id) await sb.from("learn_enrollments").upsert(row, { onConflict: "staff_id,track_id" });
  done("people");
}

async function saveModule(fd: FormData) {
  "use server";
  const sb = await guard();
  const row = {
    track_id: s(fd, "track_id"), title: s(fd, "title"), section: s(fd, "section") || null, kind: s(fd, "kind") as Kind,
    sort: Number(s(fd, "sort")) || 0, models_required: Math.max(1, Number(s(fd, "models_required")) || 1),
    submit_what: s(fd, "submit_what") || null, notion_url: s(fd, "notion_url") || null,
    checklist: s(fd, "checklist").split("\n").map((x) => x.trim()).filter(Boolean), active: fd.get("active") === "on",
  };
  if (!row.title || !KINDS.includes(row.kind)) done("tracks");
  const id = s(fd, "id");
  if (id) await sb.from("learn_modules").update(row).eq("id", id);
  else await sb.from("learn_modules").insert(row);
  done(`t-${row.track_id}`);
}

async function saveTrack(fd: FormData) {
  "use server";
  const sb = await guard();
  await sb.from("learn_tracks").update({ notion_url: s(fd, "notion_url") || null, blurb: s(fd, "blurb") || null }).eq("id", s(fd, "id"));
  done(`t-${s(fd, "id")}`);
}

async function saveLib(fd: FormData) {
  "use server";
  const sb = await guard();
  const id = s(fd, "id");
  if (fd.get("delete") === "1" && id) {
    await sb.from("learn_modules").update({ active: false }).eq("library_id", id); // keeps anyone's past sign-off
    await sb.from("learn_library").delete().eq("id", id);
    done("library");
  }
  const row = { name: s(fd, "name"), what: s(fd, "what") || null, url: s(fd, "url") || null, login: s(fd, "login") || null, password: s(fd, "password") || null, notes: s(fd, "notes") || null, sort: Number(s(fd, "sort")) || 0 };
  if (!row.name) done("library");
  if (id) {
    await sb.from("learn_library").update(row).eq("id", id);
    await sb.from("learn_modules").update({ title: row.name }).eq("library_id", id);
  } else {
    const { data: added } = await sb.from("learn_library").insert(row).select("id").single();
    // Associates visit every resource, so each new one becomes a step on their track.
    if (added) await sb.from("learn_modules").insert({
      track_id: "associate", sort: 100 + row.sort, section: OUTSIDE_SECTION, title: row.name, kind: "quiz",
      submit_what: OUTSIDE_SUBMIT, models_required: 1, checklist: [], active: true, library_id: added.id,
    });
  }
  done("library");
}

type P = { id: string; first_name: string; last_name: string; role: string; is_trainer: boolean };
type L = { id: string; name: string; what: string | null; url: string | null; login: string | null; password: string | null; notes: string | null; sort: number };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const sb = await guard();
  const [{ data: tracks }, { data: mods }, { data: enrs }, { data: staff }, { data: lib }] = await Promise.all([
    sb.from("learn_tracks").select("*").order("sort"),
    sb.from("learn_modules").select("*").order("sort"),
    sb.from("learn_enrollments").select("*").order("created_at"),
    sb.from("staff").select("id, first_name, last_name, role, is_trainer").eq("active", true).order("first_name"),
    sb.from("learn_library").select("*").order("sort"),
  ]);
  const T = (tracks ?? []) as { id: string; name: string; notion_url: string | null; blurb: string | null }[];
  const M = (mods ?? []) as Module[];
  const E = (enrs ?? []) as Enrollment[];
  const S = (staff ?? []) as P[];
  const name = (id: string | null) => S.find((p) => p.id === id)?.first_name ?? "";
  const mentors = S.filter((p) => p.is_trainer || p.role === "manager");

  const modForm = (m: Partial<Module> & { track_id: string }) => (
    <form action={saveModule} className="mform">
      {m.id && <input type="hidden" name="id" value={m.id} />}
      <input type="hidden" name="track_id" value={m.track_id} />
      <label>Title<input name="title" defaultValue={m.title ?? ""} required /></label>
      <div className="row2">
        <label>Type<select name="kind" defaultValue={m.kind ?? "model"}>{KINDS.map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}</select></label>
        <label>Models needed<input name="models_required" type="number" min={1} defaultValue={m.models_required ?? 1} /></label>
      </div>
      <div className="row2">
        <label>Section<input name="section" defaultValue={m.section ?? ""} placeholder="Weeks, Placement certifications…" /></label>
        <label>Order<input name="sort" type="number" defaultValue={m.sort ?? 99} /></label>
      </div>
      <label>What to send<input name="submit_what" defaultValue={m.submit_what ?? ""} /></label>
      <label>What you look for (one per line)<textarea name="checklist" rows={3} defaultValue={(m.checklist ?? []).join("\n")} /></label>
      <label>Notion link for this lesson<input name="notion_url" type="url" defaultValue={m.notion_url ?? ""} placeholder="Optional. Otherwise their hub opens." /></label>
      <label className="check"><input type="checkbox" name="active" defaultChecked={m.active ?? true} /> Show this to trainees</label>
      <button className="btn">{m.id ? "Save" : "Add"}</button>
    </form>
  );

  return (
    <>
      <Header title="Manage Learn" sub="Tracks, people and the library" />
      <main>
        <Back href="/more/learn" label="Learn" />
        {sp.saved && <p className="okmsg">Saved.</p>}

        <div className="label" id="people">People in training</div>
        <div className="card" style={{ padding: "4px 16px" }}>
          {E.map((e) => (
            <details key={e.id} className="lib">
              <summary><span className="tx"><b>{name(e.staff_id)} · {T.find((t) => t.id === e.track_id)?.name}</b><small>{e.status}{e.mentor_ids?.length ? ` · ${e.mentor_ids.map(name).join(", ")}` : ""}</small></span></summary>
              <form action={saveEnrollment} className="mform">
                <input type="hidden" name="id" value={e.id} />
                <input type="hidden" name="staff_id" value={e.staff_id} /><input type="hidden" name="track_id" value={e.track_id} />
                <div className="row2">
                  <label>Started<input type="date" name="started_on" defaultValue={e.started_on} /></label>
                  <label>Status<select name="status" defaultValue={e.status}><option value="active">Active</option><option value="paused">Paused</option><option value="graduated">Graduated</option></select></label>
                </div>
                <label>Mentors (can see their progress)</label>
                <div className="checks">{mentors.map((p) => <label key={p.id}><input type="checkbox" name="mentor_ids" value={p.id} defaultChecked={e.mentor_ids?.includes(p.id)} />{p.first_name}</label>)}</div>
                <label>Their Notion hub<input name="notion_url" type="url" defaultValue={e.notion_url ?? ""} placeholder="Link to their own Notion page" /></label>
                <button className="btn">Save</button>
              </form>
            </details>
          ))}
          <details className="lib" open={!E.length}>
            <summary><span className="tx"><b>+ Add someone to a track</b></span></summary>
            <form action={saveEnrollment} className="mform">
              <div className="row2">
                <label>Person<select name="staff_id" required>{S.map((p) => <option key={p.id} value={p.id}>{p.first_name} {p.last_name}</option>)}</select></label>
                <label>Track<select name="track_id">{T.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
              </div>
              <div className="row2">
                <label>Started<input type="date" name="started_on" /></label>
              </div>
              <label>Mentors</label>
              <div className="checks">{mentors.map((p) => <label key={p.id}><input type="checkbox" name="mentor_ids" value={p.id} />{p.first_name}</label>)}</div>
              <label>Their Notion hub<input name="notion_url" type="url" placeholder="Link to their own Notion page" /></label>
              <button className="btn">Add</button>
            </form>
          </details>
        </div>
        <p className="note">Only mentors listed here, and managers, can see someone&apos;s progress. To make someone a mentor, they need the Trainer flag on their staff record.</p>

        <div className="label" id="tracks">Tracks and test-outs</div>
        {T.map((t) => (
          <details key={t.id} className="card lib" id={`t-${t.id}`} style={{ marginBottom: 10 }}>
            <summary><span className="tx"><b>{t.name}</b><small>{M.filter((m) => m.track_id === t.id && m.active).length} items</small></span></summary>
            <form action={saveTrack} className="mform">
              <input type="hidden" name="id" value={t.id} />
              <label>Master page in Notion<input name="notion_url" type="url" defaultValue={t.notion_url ?? ""} /></label>
              <label>Short description<input name="blurb" defaultValue={t.blurb ?? ""} /></label>
              <button className="minibtn dark">Save track</button>
            </form>
            {M.filter((m) => m.track_id === t.id).map((m) => (
              <details key={m.id} className="lib">
                <summary><span className="tx"><b style={m.active ? undefined : { textDecoration: "line-through" }}>{m.title}</b><small>{m.section ?? ""} · {KIND_LABEL[m.kind]}{m.kind === "model" ? ` · ${m.models_required} models` : ""}</small></span></summary>
                {modForm(m)}
              </details>
            ))}
            <details className="lib"><summary><span className="tx"><b>+ Add to {t.name}</b></span></summary>{modForm({ track_id: t.id })}</details>
          </details>
        ))}

        <div className="label" id="library">Library</div>
        <div className="card" style={{ padding: "4px 16px" }}>
          {((lib ?? []) as L[]).concat([{ id: "", name: "", what: null, url: null, login: null, password: null, notes: null, sort: 99 }]).map((x) => (
            <details key={x.id || "new"} className="lib">
              <summary><span className="tx"><b>{x.name || "+ Add to the library"}</b>{x.what && <small>{x.what}</small>}</span></summary>
              <form action={saveLib} className="mform">
                {x.id && <input type="hidden" name="id" value={x.id} />}
                <div className="row2">
                  <label>Name<input name="name" defaultValue={x.name} required /></label>
                  <label>Order<input name="sort" type="number" defaultValue={x.sort} /></label>
                </div>
                <label>What it offers<textarea name="what" rows={3} defaultValue={x.what ?? ""} placeholder="Classes, how-to videos, certifications…" /></label>
                <label>Website<input name="url" type="url" defaultValue={x.url ?? ""} /></label>
                <div className="row2">
                  <label>Login<input name="login" defaultValue={x.login ?? ""} autoCapitalize="none" autoCorrect="off" /></label>
                  <label>Password<input name="password" defaultValue={x.password ?? ""} autoCapitalize="none" autoCorrect="off" /></label>
                </div>
                <label>Notes<textarea name="notes" rows={2} defaultValue={x.notes ?? ""} /></label>
                <button className="btn">{x.id ? "Save" : "Add"}</button>
                {x.id && <button className="linkbtn" name="delete" value="1">Remove from library</button>}
              </form>
            </details>
          ))}
        </div>
        <p className="note">Logins here are visible to everyone signed in to the app. Each resource you add also becomes a required step on the Associate track (Outside education). To skip it for associates, untick &quot;Show this to trainees&quot; on that step under Tracks.</p>
      </main>
    </>
  );
}
