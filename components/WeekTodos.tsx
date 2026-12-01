import { revalidatePath } from "next/cache";
import { getMe, supabaseServer } from "@/lib/supabase/server";
import { todayISO } from "@/lib/dates";

/** Monday of the week that `day` is in (YYYY-MM-DD). */
export function mondayOf(day: string) {
  const d = new Date(day + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

async function done(fd: FormData) {
  "use server";
  const me = await getMe();
  if (!me) return;
  const sb = await supabaseServer();
  const id = String(fd.get("id"));
  if (fd.get("undo") === "1") await sb.from("week_todo_done").delete().eq("todo_id", id).eq("staff_id", me.id);
  else {
    const answer = fd.has("answer") ? String(fd.get("answer") ?? "").trim().slice(0, 1000) : null;
    if (fd.has("answer") && !answer) return;
    await sb.from("week_todo_done").upsert({ todo_id: id, staff_id: me.id, answer, done_at: new Date().toISOString() });
  }
  revalidatePath("/");
}

async function addTodo(fd: FormData) {
  "use server";
  const me = await getMe();
  const title = String(fd.get("title") ?? "").trim().slice(0, 200);
  if (me?.role !== "manager" || !title) return;
  let link = String(fd.get("link") ?? "").trim() || null;
  if (link && !/^(https:\/\/|\/)/.test(link)) link = null;
  const sb = await supabaseServer();
  await sb.from("week_todos").insert({ week_of: mondayOf(todayISO()), title, link, kind: fd.get("kind") === "answer" ? "answer" : "check", sort: Date.now() % 1e9 });
  revalidatePath("/");
}

async function removeTodo(fd: FormData) {
  "use server";
  const me = await getMe();
  if (me?.role !== "manager") return;
  const sb = await supabaseServer();
  await sb.from("week_todos").delete().eq("id", String(fd.get("id")));
  revalidatePath("/");
}

async function setLink(fd: FormData) {
  "use server";
  const me = await getMe();
  if (me?.role !== "manager") return;
  const link = String(fd.get("link") ?? "").trim();
  if (link && !/^(https:\/\/|\/)/.test(link)) return;
  const sb = await supabaseServer();
  await sb.from("week_todos").update({ link: link || null }).eq("id", String(fd.get("id")));
  revalidatePath("/");
}

type Todo = { id: string; title: string; link: string | null; kind: "check" | "answer" };
type Done = { todo_id: string; staff_id: string; answer: string | null; staff: unknown };

/** Home card: this week's to-dos. Everyone checks theirs off; managers add items and see who's done. */
export default async function WeekTodos({ meId, isManager, extra }: { meId: string; isManager: boolean; extra?: React.ReactNode }) {
  const sb = await supabaseServer();
  const week = mondayOf(todayISO());
  const { data: todos } = await sb.from("week_todos").select("id, title, link, kind").eq("week_of", week).order("sort");
  if (!todos?.length && !isManager && !extra) return null;
  const ids = (todos ?? []).map((t) => t.id);
  const [{ data: doneRows }, { count: teamSize }] = await Promise.all([
    ids.length ? sb.from("week_todo_done").select("todo_id, staff_id, answer, staff:staff_id(first_name)").in("todo_id", ids) : Promise.resolve({ data: [] as Done[] }),
    isManager ? sb.from("staff").select("id", { count: "exact", head: true }).eq("active", true) : Promise.resolve({ count: null }),
  ]);
  const all = (doneRows ?? []) as Done[];
  const mine = new Map(all.filter((d) => d.staff_id === meId).map((d) => [d.todo_id, d]));
  const left = (todos ?? []).filter((t) => !mine.has(t.id)).length;
  const ext = (l: string) => l.startsWith("https://");
  return (
    <>
      <div className="label">This week&apos;s to-dos{todos?.length ? ` · ${todos.length - left} of ${todos.length} done` : ""}</div>
      <div className="card">
        {(todos as Todo[] | null)?.map((t) => {
          const d = mine.get(t.id);
          const who = all.filter((x) => x.todo_id === t.id);
          return (
            <div key={t.id} className={`li ${d ? "off" : ""}`} style={{ alignItems: "flex-start" }}>
              <form action={done}>
                <input type="hidden" name="id" value={t.id} />
                {d ? <><input type="hidden" name="undo" value="1" /><button className="minibtn" style={{ margin: 0 }} aria-label="Undo">✓</button></>
                  : t.kind === "check" ? <button className="minibtn" style={{ margin: 0 }} aria-label="Mark done">○</button>
                  : <span className="minibtn" style={{ margin: 0, display: "inline-block" }} aria-hidden="true">○</span>}
              </form>
              <span className="tx" style={{ flex: 1 }}>
                <b>{t.link ? <a href={t.link} {...(ext(t.link) ? { target: "_blank", rel: "noopener noreferrer" } : {})}>{t.title} ›</a> : t.title}</b>
                {t.kind === "answer" && (d
                  ? <small>Your answer: {d.answer}</small>
                  : (
                    <form action={done} style={{ marginTop: 6 }}>
                      <input type="hidden" name="id" value={t.id} />
                      <textarea name="answer" rows={2} required maxLength={1000} aria-label={t.title} />
                      <button className="minibtn dark">Send</button>
                    </form>
                  ))}
                {isManager && (
                  <details style={{ marginTop: 4 }}>
                    <summary className="note" style={{ margin: 0 }}>{who.length} of {teamSize ?? "?"} done · manage</summary>
                    {who.map((x) => <small key={x.staff_id} style={{ display: "block" }}>✓ {(x.staff as { first_name: string } | null)?.first_name}{x.answer ? `: ${x.answer}` : ""}</small>)}
                    <form action={setLink} style={{ display: "flex", gap: 6, marginTop: 6 }}>
                      <input type="hidden" name="id" value={t.id} />
                      <input name="link" defaultValue={t.link ?? ""} placeholder="Paste a link (Loom, page…)" aria-label="Link" />
                      <button className="minibtn" style={{ margin: 0 }}>Save</button>
                    </form>
                    <form action={removeTodo}><input type="hidden" name="id" value={t.id} /><button className="linkbtn">Remove this to-do</button></form>
                  </details>
                )}
              </span>
            </div>
          );
        })}
        {extra}
        {!todos?.length && !extra && <p style={{ margin: 0 }}>No to-dos this week yet.</p>}
        {isManager && (
          <details style={{ marginTop: 10 }}>
            <summary><b>+ Add a to-do for this week</b></summary>
            <form action={addTodo}>
              <label htmlFor="wt">To-do</label>
              <input id="wt" name="title" required maxLength={200} placeholder="e.g. Watch the concierge training video" />
              <label htmlFor="wl">Link (optional)</label>
              <input id="wl" name="link" placeholder="https://www.loom.com/share/…" />
              <label htmlFor="wk">Type</label>
              <select id="wk" name="kind" defaultValue="check">
                <option value="check">Tap when done</option>
                <option value="answer">Type an answer</option>
              </select>
              <button className="btn">Add to-do</button>
            </form>
          </details>
        )}
      </div>
    </>
  );
}
