import { revalidatePath } from "next/cache";
import Header from "@/components/Header";
import Back from "@/components/Back";
import { getMe, supabaseServer } from "@/lib/supabase/server";
import { stamp, todayISO } from "@/lib/dates";

const TABS = { opening: "Opening", closing: "Closing", last_out: "Last out" } as const;
type Kind = keyof typeof TABS;

async function toggle(fd: FormData) {
  "use server";
  const me = await getMe();
  if (!me) return;
  const sb = await supabaseServer();
  const task = String(fd.get("task")), day = todayISO();
  if (fd.get("done") === "1") await sb.from("duty_checks").delete().eq("task_id", task).eq("day", day);
  else await sb.from("duty_checks").insert({ task_id: task, day, done_by: me.id });
  revalidatePath("/more/duties");
}

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const tab: Kind = sp.t in TABS ? (sp.t as Kind) : "opening";
  await getMe();
  const sb = await supabaseServer();
  const day = todayISO(), month = day.slice(0, 8) + "01";
  const [{ data: tasks }, { data: checks }, { data: zones }, { data: assigned }] = await Promise.all([
    sb.from("duty_tasks").select("id, grp, task, sort").eq("kind", tab).order("sort"),
    sb.from("duty_checks").select("task_id, done_at, staff:done_by(first_name)").eq("day", day),
    sb.from("closing_zones").select("name"),
    sb.from("zone_assignments").select("zone, staff:staff_id(first_name)").eq("month", month),
  ]);
  const done = new Map((checks ?? []).map((c) => [c.task_id, c]));
  const groups = [...new Set((tasks ?? []).map((t) => t.grp))];
  const who = (z: string) => (assigned ?? []).filter((a) => a.zone === z).map((a) => (a.staff as unknown as { first_name: string })?.first_name).join(" & ");
  const count = (tasks ?? []).filter((t) => done.has(t.id)).length;
  return (
    <>
      <Header title="Opening & closing" sub={`Today · ${count} of ${(tasks ?? []).length} ${TABS[tab].toLowerCase()} tasks done`} />
      <main>
        <Back />
        <nav className="seg">{(Object.keys(TABS) as Kind[]).map((k) => <a key={k} className="segbtn" href={`/more/duties?t=${k}`} aria-pressed={k === tab}>{TABS[k]}</a>)}</nav>
        {groups.length ? groups.map((g) => (
          <div key={g}>
            <div className="label">{g}{tab === "closing" && (zones ?? []).some((z) => z.name === g) ? ` · ${who(g) || "not assigned"}` : ""}</div>
            <div className="card">
              {(tasks ?? []).filter((t) => t.grp === g).map((t) => {
                const c = done.get(t.id);
                return (
                  <form action={toggle} className={`li ${c ? "off" : ""}`} key={t.id}>
                    <input type="hidden" name="task" value={t.id} />
                    <input type="hidden" name="done" value={c ? "1" : "0"} />
                    <button className="minibtn" style={{ margin: 0 }} aria-label={c ? "Uncheck" : "Check off"}>{c ? "✓" : "○"}</button>
                    <span className="tx"><b>{t.task}</b>{c && <small>{(c.staff as unknown as { first_name: string } | null)?.first_name} · {stamp(c.done_at)}</small>}</span>
                  </form>
                );
              })}
            </div>
          </div>
        )) : <p className="note">No {TABS[tab].toLowerCase()} tasks set up yet.</p>}
        <p className="note">Checklist resets every day. Closing zone assignments change monthly; Kimber sets them.</p>
      </main>
    </>
  );
}
