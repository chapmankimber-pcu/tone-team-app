import { revalidatePath } from "next/cache";
import { notFound, redirect } from "next/navigation";
import Header from "@/components/Header";
import CopyHuddle from "@/components/CopyHuddle";
import { getMe, supabaseServer } from "@/lib/supabase/server";
import { TZ } from "@/lib/dates";
import { loomEmbed, loomId } from "@/lib/huddles";

async function toggle(fd: FormData) {
  "use server";
  const me = await getMe();
  if (!me) return;
  const id = String(fd.get("id"));
  const sb = await supabaseServer();
  if (fd.get("watched") === "1") await sb.from("huddle_views").delete().eq("huddle_id", id).eq("staff_id", me.id);
  else await sb.from("huddle_views").upsert({ huddle_id: id, staff_id: me.id });
  revalidatePath(`/more/huddles/${id}`); revalidatePath("/more/huddles"); revalidatePath("/");
}

async function remove(fd: FormData) {
  "use server";
  const me = await getMe();
  if (me?.role !== "manager") return;
  const sb = await supabaseServer();
  await sb.from("huddles").delete().eq("id", String(fd.get("id")));
  revalidatePath("/more/huddles"); revalidatePath("/");
  redirect("/more/huddles");
}

const lines = (s: string | null) => (s ?? "").split("\n").map((x) => x.trim()).filter(Boolean);

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string>> }) {
  const { id } = await params;
  const sp = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const me = (await getMe())!;
  const isManager = me.role === "manager";
  const sb = await supabaseServer();
  const [{ data: h }, { data: views }, { data: team }] = await Promise.all([
    sb.from("huddles").select("id, title, loom_url, huddle_date, takeaways, covered, required").eq("id", id).maybeSingle(),
    sb.from("huddle_views").select("staff_id, watched_at").eq("huddle_id", id),
    isManager ? sb.from("staff").select("id, first_name, last_name").eq("active", true).order("first_name") : Promise.resolve({ data: null }),
  ]);
  if (!h) notFound();
  const vid = loomId(h.loom_url);
  const watched = (views ?? []).some((v) => v.staff_id === me.id);
  const seen = new Map((views ?? []).map((v) => [v.staff_id, v.watched_at]));
  const when = (t: string) => new Intl.DateTimeFormat("en-US", { timeZone: TZ, month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(t));
  const dateLabel = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", weekday: "short", month: "short", day: "numeric", year: "numeric" }).format(new Date(h.huddle_date));
  const slackText = `New huddle: ${h.title} (${dateLabel}). Watch it in the Tone app under More › Huddles and tap "Mark as watched" when you're done. ${h.loom_url}`;
  return (
    <>
      <Header title="Huddle" sub={dateLabel} />
      <main>
        <a href="/more/huddles" className="note" style={{ display: "inline-block", marginBottom: 8 }}>‹ All huddles</a>
        <h2 style={{ margin: "4px 0 10px" }}>{h.title}</h2>
        {vid && (
          <div className="vid">
            <iframe src={loomEmbed(vid)} title={h.title} allow="fullscreen; picture-in-picture" allowFullScreen loading="lazy" />
          </div>
        )}
        <p className="note" style={{ marginTop: 6 }}>
          Video not playing? <a href={h.loom_url} target="_blank" rel="noopener noreferrer">Open it in Loom</a>
        </p>
        <form action={toggle}>
          <input type="hidden" name="id" value={h.id} />
          <input type="hidden" name="watched" value={watched ? "1" : "0"} />
          {watched
            ? <p style={{ margin: "8px 0 0" }}><span className="tag ok">You marked this watched</span> <button className="linkbtn">Undo</button></p>
            : <button className="btn">Mark as watched</button>}
        </form>
        {lines(h.covered).length > 0 && (
          <section className="card" style={{ marginTop: 14 }}>
            <p className="label" style={{ marginTop: 0 }}>What&apos;s covered</p>
            <ul style={{ margin: 0, paddingLeft: 20 }}>{lines(h.covered).map((l, i) => <li key={i}>{l}</li>)}</ul>
          </section>
        )}
        {lines(h.takeaways).length > 0 && (
          <section className="card" style={{ marginTop: 10 }}>
            <p className="label" style={{ marginTop: 0 }}>Key takeaways</p>
            <ul style={{ margin: 0, paddingLeft: 20 }}>{lines(h.takeaways).map((l, i) => <li key={i}>{l}</li>)}</ul>
          </section>
        )}
        {isManager && team && (
          <section className="card" style={{ marginTop: 10 }}>
            <p className="label" style={{ marginTop: 0 }}>Who has watched ({seen.size} of {team.length})</p>
            <p className="note" style={{ marginTop: 0 }}>This shows who tapped &quot;Mark as watched&quot;. The app can&apos;t see how much of the video they played.</p>
            {team.map((p) => (
              <div className="item" key={p.id}>
                <span>{p.first_name} {p.last_name}</span>
                <span className="m">{seen.has(p.id) ? `✓ ${when(seen.get(p.id)!)}` : "Not yet"}</span>
              </div>
            ))}
            {sp.new === "1" && <p className="warn">Added. Copy the message below and post it in #announcements so the team knows.</p>}
            <CopyHuddle text={slackText} />
            <details style={{ marginTop: 10 }}>
              <summary className="linkbtn">Delete huddle</summary>
              <form action={remove}>
                <input type="hidden" name="id" value={h.id} />
                <p className="note">This removes it from the app and clears who watched it. The video stays in Loom.</p>
                <button className="minibtn">Yes, delete it</button>
              </form>
            </details>
          </section>
        )}
      </main>
    </>
  );
}
