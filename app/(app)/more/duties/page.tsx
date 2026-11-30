import { revalidatePath } from "next/cache";
import Header from "@/components/Header";
import Back from "@/components/Back";
import { getMe, supabaseServer } from "@/lib/supabase/server";
import { stamp, todayISO } from "@/lib/dates";

const TABS = { opening: "Opening", closing: "Closing", last_out: "Last out", laundry: "Laundry" } as const;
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

async function assign(fd: FormData) {
  "use server";
  const me = await getMe();
  if (me?.role !== "manager") return;
  const month = String(fd.get("month"));
  const rows: { zone: string; month: string; staff_id: string }[] = [];
  for (const [k, v] of fd.entries()) {
    if (!k.startsWith("z:") || !v) continue;
    const zone = k.slice(2).replace(/#\d$/, "");
    if (!rows.some((r) => r.zone === zone && r.staff_id === v)) rows.push({ zone, month, staff_id: String(v) });
  }
  const sb = await supabaseServer();
  await sb.from("zone_assignments").delete().eq("month", month);
  if (rows.length) await sb.from("zone_assignments").insert(rows);
  revalidatePath("/more/duties");
}

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const tab: Kind = sp.t in TABS ? (sp.t as Kind) : "opening";
  const me = (await getMe())!;
  const sb = await supabaseServer();
  const day = todayISO(), month = day.slice(0, 8) + "01";
  const d = new Date(month + "T12:00:00Z"); d.setUTCMonth(d.getUTCMonth() + 1);
  const nextMonth = d.toISOString().slice(0, 10);
  const editMonth = sp.m === "next" ? nextMonth : month;
  const monthName = (m: string) => new Date(m + "T12:00:00Z").toLocaleDateString("en-US", { timeZone: "UTC", month: "long" });
  const [{ data: tasks }, { data: checks }, { data: zones }, { data: assigned }] = await Promise.all([
    sb.from("duty_tasks").select("id, grp, task, sort").eq("kind", tab).order("sort"),
    sb.from("duty_checks").select("task_id, done_at, staff:done_by(first_name)").eq("day", day),
    sb.from("closing_zones").select("name, pair"),
    sb.from("zone_assignments").select("zone, staff:staff_id(first_name)").eq("month", month),
  ]);
  const isManager = me.role === "manager";
  const [{ data: team }, { data: editRows }] = isManager && tab === "closing"
    ? await Promise.all([
        sb.from("staff").select("id, first_name").eq("active", true).neq("first_name", "Test").order("first_name"),
        sb.from("zone_assignments").select("zone, staff_id").eq("month", editMonth),
      ])
    : [{ data: null }, { data: null }];
  const done = new Map((checks ?? []).map((c) => [c.task_id, c]));
  const groups = [...new Set((tasks ?? []).map((t) => t.grp))];
  const who = (z: string) => (assigned ?? []).filter((a) => a.zone === z).map((a) => (a.staff as unknown as { first_name: string })?.first_name).join(" & ");
  const count = (tasks ?? []).filter((t) => done.has(t.id)).length;
  return (
    <>
      <Header title="Salon responsibilities" sub={`Today · ${count} of ${(tasks ?? []).length} ${TABS[tab].toLowerCase()} tasks done`} />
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
        {isManager && tab === "closing" && (
          <details className="card" style={{ marginTop: 16 }} open={!!sp.m}>
            <summary><b>Assign closing zones</b> (managers)</summary>
            <nav className="seg" style={{ marginTop: 10 }}>
              <a className="segbtn" href="/more/duties?t=closing&m=this" aria-pressed={editMonth === month}>{monthName(month)}</a>
              <a className="segbtn" href="/more/duties?t=closing&m=next" aria-pressed={editMonth === nextMonth}>{monthName(nextMonth)}</a>
            </nav>
            <form action={assign}>
              <input type="hidden" name="month" value={editMonth} />
              {(zones ?? []).map((z) => {
                const cur = (editRows ?? []).filter((r) => r.zone === z.name).map((r) => r.staff_id);
                return (
                  <div key={z.name}>
                    <label>{z.name}{z.pair ? " (pair)" : " (solo)"}</label>
                    <div className={z.pair ? "row2" : ""}>
                      {(z.pair ? [0, 1] : [0]).map((i) => (
                        <select key={i} name={`z:${z.name}#${i}`} defaultValue={cur[i] ?? ""}>
                          <option value="">Nobody</option>
                          {(team ?? []).map((t) => <option key={t.id} value={t.id}>{t.first_name}</option>)}
                        </select>
                      ))}
                    </div>
                  </div>
                );
              })}
              <button className="btn">Save {monthName(editMonth)} zones</button>
            </form>
          </details>
        )}
        <p className="note">Checklist resets every day. Closing zone assignments change monthly; Kimber sets them.</p>
      </main>
    </>
  );
}
