import { redirect } from "next/navigation";
import Header from "@/components/Header";
import Back from "@/components/Back";
import { getMe, supabaseServer } from "@/lib/supabase/server";

// Manager report (Kimber 2026-12-07): who did each weekly to-do (incl. Bloom answers) and who marked
// each required huddle watched. Only what people tapped in the app; Loom views are not tracked.
type Person = { id: string; first_name: string; last_name: string; start_date: string | null };

export default async function Page() {
  const me = (await getMe())!;
  if (me.role !== "manager") redirect("/more");
  const sb = await supabaseServer();
  const since = new Date(Date.now() - 42 * 864e5).toISOString().slice(0, 10);
  const [{ data: team }, { data: todos }, { data: done }, { data: huddles }, { data: views }] = await Promise.all([
    sb.from("staff").select("id, first_name, last_name, start_date").eq("active", true).neq("first_name", "Test").order("first_name"),
    sb.from("week_todos").select("id, title, kind, week_of, sort").gte("week_of", since).order("week_of", { ascending: false }).order("sort"),
    sb.from("week_todo_done").select("todo_id, staff_id, answer, done_at"),
    sb.from("huddles").select("id, title, huddle_date, required").eq("required", true).order("huddle_date", { ascending: false }).limit(6),
    sb.from("huddle_views").select("huddle_id, staff_id"),
  ]);
  const people = (team ?? []) as Person[];
  const today = new Date().toISOString().slice(0, 10);
  const isNew = (p: Person, from: string) => !!p.start_date && p.start_date > from;
  const nm = (p: Person) => p.first_name;
  const day = (d: string) => new Date(d + "T12:00:00Z").toLocaleDateString("en-US", { timeZone: "UTC", month: "short", day: "numeric" });

  return (
    <>
      <Header title="Team check-in report" sub="Who has done what in the app" />
      <main>
        <Back />
        <p className="note">This only counts what people tapped in the app (a to-do checked off, a huddle marked watched). The app can&apos;t see whether someone actually watched a Loom video.</p>

        <div className="label">Weekly to-dos (last 6 weeks)</div>
        {(todos ?? []).length ? (todos ?? []).map((t) => {
          const d = (done ?? []).filter((x) => x.todo_id === t.id);
          const did = people.filter((p) => d.some((x) => x.staff_id === p.id));
          const notYet = people.filter((p) => !d.some((x) => x.staff_id === p.id) && !isNew(p, t.week_of));
          const newbies = people.filter((p) => !d.some((x) => x.staff_id === p.id) && isNew(p, t.week_of));
          return (
            <div className="card" key={t.id}>
              <b>{t.title}</b>
              <small className="note" style={{ display: "block" }}>Week of {day(t.week_of)} · {did.length} of {people.length - newbies.length} done</small>
              {t.kind === "answer" ? (
                did.map((p) => <p key={p.id} style={{ margin: "8px 0 0" }}><b>{nm(p)}:</b> {d.find((x) => x.staff_id === p.id)?.answer}</p>)
              ) : (
                <p style={{ margin: "8px 0 0" }}><b>Done:</b> {did.map(nm).join(", ") || "no one yet"}</p>
              )}
              <p style={{ margin: "6px 0 0" }}><b>Not yet:</b> {notYet.map(nm).join(", ") || "everyone's done"}</p>
              {newbies.length > 0 && <p className="note" style={{ margin: "4px 0 0" }}>Started after this week: {newbies.map(nm).join(", ")}</p>}
            </div>
          );
        }) : <p className="note">No to-dos in the last 6 weeks.</p>}

        <div className="label">Required huddles (marked watched)</div>
        {(huddles ?? []).length ? (huddles ?? []).map((h) => {
          const v = (views ?? []).filter((x) => x.huddle_id === h.id);
          const did = people.filter((p) => v.some((x) => x.staff_id === p.id));
          const notYet = people.filter((p) => !v.some((x) => x.staff_id === p.id) && !isNew(p, h.huddle_date));
          return (
            <div className="card" key={h.id}>
              <b>{h.title}</b>
              <small className="note" style={{ display: "block" }}>{day(h.huddle_date)} · {did.length} watched</small>
              <p style={{ margin: "8px 0 0" }}><b>Watched:</b> {did.map(nm).join(", ") || "no one yet"}</p>
              <p style={{ margin: "6px 0 0" }}><b>Not yet:</b> {notYet.map(nm).join(", ") || "everyone"}</p>
            </div>
          );
        }) : <p className="note">No required huddles yet.</p>}
        <p className="note">As of {day(today)}.</p>
      </main>
    </>
  );
}
