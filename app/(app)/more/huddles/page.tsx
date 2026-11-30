import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import Header from "@/components/Header";
import { getMe, supabaseServer } from "@/lib/supabase/server";
import { TZ } from "@/lib/dates";
import { loomId, loomShare } from "@/lib/huddles";

async function add(fd: FormData) {
  "use server";
  const me = await getMe();
  if (me?.role !== "manager") return;
  const title = String(fd.get("title") ?? "").trim();
  const id = loomId(String(fd.get("loom") ?? ""));
  const date = String(fd.get("date") ?? "");
  if (!title || !date) return;
  if (!id) redirect("/more/huddles?bad=1");
  const sb = await supabaseServer();
  const { data } = await sb.from("huddles").insert({
    title, loom_url: loomShare(id), huddle_date: date,
    takeaways: String(fd.get("takeaways") ?? "").trim() || null,
    covered: String(fd.get("covered") ?? "").trim() || null,
    required: fd.get("required") === "on",
    posted_by: me.id,
  }).select("id").single();
  revalidatePath("/more/huddles"); revalidatePath("/");
  if (data) redirect(`/more/huddles/${data.id}?new=1`);
}

const day = (d: string) => new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "short", day: "numeric", year: "numeric" }).format(new Date(d));

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const me = (await getMe())!;
  const isManager = me.role === "manager";
  const sb = await supabaseServer();
  const q = (sp.q ?? "").trim();
  let hq = sb.from("huddles").select("id, title, huddle_date, required").order("huddle_date", { ascending: false }).order("posted_at", { ascending: false });
  if (q) hq = hq.ilike("title", `%${q.replace(/[%_]/g, "")}%`);
  const [{ data: list }, { data: views }, { count: teamSize }] = await Promise.all([
    hq,
    sb.from("huddle_views").select("huddle_id, staff_id"),
    sb.from("staff").select("id", { count: "exact", head: true }).eq("active", true),
  ]);
  const mine = new Set((views ?? []).filter((v) => v.staff_id === me.id).map((v) => v.huddle_id));
  const count = (id: string) => (views ?? []).filter((v) => v.huddle_id === id).length;
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date());
  return (
    <>
      <Header title="Huddles" sub="Weekly team huddles, newest first" />
      <main>
        <a href="/more" className="note" style={{ display: "inline-block", marginBottom: 8 }}>‹ More</a>
        {isManager && (
          <details className="card" style={{ marginBottom: 12 }} open={sp.bad === "1"}>
            <summary><b>+ Add a huddle</b></summary>
            <form action={add}>
              <label htmlFor="l">Loom link</label>
              <input id="l" name="loom" type="url" inputMode="url" placeholder="https://www.loom.com/share/…" required />
              {sp.bad === "1" && <p className="warn">That doesn&apos;t look like a Loom share link. In Loom, tap Share, then Copy link, and paste it here.</p>}
              <label htmlFor="t">Title</label>
              <input id="t" name="title" required />
              <label htmlFor="d">Huddle date</label>
              <input id="d" name="date" type="date" defaultValue={today} required />
              <label htmlFor="k">Key takeaways (optional, one per line)</label>
              <textarea id="k" name="takeaways" rows={3} />
              <label htmlFor="c">What&apos;s covered, with times (optional, one per line)</label>
              <textarea id="c" name="covered" rows={3} placeholder={"0:00 Wins from last week\n12:30 Holiday booking push"} />
              <label style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 12 }}>
                <input type="checkbox" name="required" defaultChecked style={{ width: "auto", minHeight: 0 }} /> Everyone must mark it watched
              </label>
              <button className="btn">Add huddle</button>
            </form>
          </details>
        )}
        <form method="get" style={{ marginBottom: 12 }}>
          <input name="q" type="search" defaultValue={q} placeholder="Search huddles by title" aria-label="Search huddles" />
        </form>
        {list && list.length ? list.map((h) => (
          <a className="card" key={h.id} href={`/more/huddles/${h.id}`} style={{ display: "block", color: "inherit", textDecoration: "none", marginBottom: 10 }}>
            <div className="ann"><div className="r"><span>▶︎ {day(h.huddle_date)}</span>{isManager && <span>{count(h.id)} of {teamSize ?? "?"} watched</span>}</div></div>
            <b>{h.title}</b>
            <div>
              {mine.has(h.id) ? <span className="tag ok">Watched</span> : h.required ? <span className="tag hot">Must watch</span> : <span className="tag">Not watched</span>}
            </div>
          </a>
        )) : <p className="note">{q ? "No huddles match that search." : "No huddles yet."}</p>}
      </main>
    </>
  );
}
