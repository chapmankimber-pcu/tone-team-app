import { revalidatePath } from "next/cache";
import Header from "@/components/Header";
import Back from "@/components/Back";
import { getMe, supabaseServer } from "@/lib/supabase/server";
import { stamp, todayISO, TZ } from "@/lib/dates";
import { appointmentsCached } from "@/lib/phorest";

const TABS = { opening: "Opening", closing: "Closing", last_out: "Last out", laundry: "Laundry", foils: "Foils" } as const;
const LAUNDRY = ["Added a load to the washer", "Switched to the dryer", "Folded and stocked", "Checked, nothing needed"];
const FOILS = 60; // each stylist tears 60 foils per shift (Kimber 2026-11-30)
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

async function logChore(fd: FormData) {
  "use server";
  const me = await getMe();
  const kind = String(fd.get("kind"));
  if (!me || (kind !== "laundry" && kind !== "foils")) return;
  const what = kind === "laundry" ? String(fd.get("what") ?? "") : String(FOILS);
  if (kind === "laundry" && !LAUNDRY.includes(what)) return;
  const sb = await supabaseServer();
  await sb.from("chore_log").insert({ kind, day: todayISO(), what, staff_id: me.id });
  revalidatePath("/more/duties");
}

async function undoChore(fd: FormData) {
  "use server";
  const me = await getMe();
  if (!me) return;
  const sb = await supabaseServer();
  await sb.from("chore_log").delete().eq("id", String(fd.get("id")));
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
  const chore = tab === "laundry" || tab === "foils";
  const [{ data: log }, working] = chore
    ? await Promise.all([
        sb.from("chore_log").select("id, what, at, staff_id, staff:staff_id(first_name)").eq("kind", tab).eq("day", day).order("at", { ascending: false }),
        tab === "foils" ? workingToday(sb, day) : Promise.resolve([]),
      ])
    : [{ data: null }, []];
  const done = new Map((checks ?? []).map((c) => [c.task_id, c]));
  const groups = [...new Set((tasks ?? []).map((t) => t.grp))];
  const who = (z: string) => (assigned ?? []).filter((a) => a.zone === z).map((a) => (a.staff as unknown as { first_name: string })?.first_name).join(" & ");
  const count = (tasks ?? []).filter((t) => done.has(t.id)).length;
  return (
    <>
      <Header title="Salon responsibilities" sub={chore ? "Today" : `Today · ${count} of ${(tasks ?? []).length} ${TABS[tab].toLowerCase()} tasks done`} />
      <main>
        <Back />
        <nav className="seg">{(Object.keys(TABS) as Kind[]).map((k) => <a key={k} className="segbtn" href={`/more/duties?t=${k}`} aria-pressed={k === tab}>{TABS[k]}</a>)}</nav>
        {tab === "laundry" && <Laundry log={log ?? []} meId={me.id} isManager={isManager} />}
        {tab === "foils" && <Foils log={log ?? []} meId={me.id} working={working} />}
        {chore ? null : groups.length ? groups.map((g) => (
          <div key={g}>
            <div className="label">{g}{tab === "closing" && (zones ?? []).some((z) => z.name === g) ? ` · ${who(g) || (/color bar/i.test(g) ? "everyone" : "not assigned")}` : ""}</div>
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
        {!chore && <p className="note">Checklist resets every day. Closing zone assignments change monthly; Kimber sets them.</p>}
      </main>
    </>
  );
}

type LogRow = { id: string; what: string | null; at: string; staff_id: string; staff: unknown };
const first = (r: LogRow) => (r.staff as { first_name: string } | null)?.first_name ?? "Someone";
const time = (ts: string) => new Intl.DateTimeFormat("en-US", { timeZone: TZ, hour: "numeric", minute: "2-digit" }).format(new Date(ts));

/** Laundry gets checked once an hour: log what you did; the top shows when the next check is due. */
function Laundry({ log, meId, isManager }: { log: LogRow[]; meId: string; isManager: boolean }) {
  const last = log[0];
  const mins = last ? Math.floor((Date.now() - Date.parse(last.at)) / 60000) : null;
  const due = last ? new Date(Date.parse(last.at) + 3600_000).toISOString() : null;
  return (
    <>
      <div className="card" style={{ marginTop: 10 }}>
        {last ? (
          <p style={{ margin: 0 }}>
            Last check <b>{time(last.at)}</b> by {first(last)}.{" "}
            {mins! >= 60 ? <span className="tag hot">Overdue, check now</span> : <span className="tag ok">Next due {time(due!)}</span>}
          </p>
        ) : <p style={{ margin: 0 }}>No laundry check yet today. <span className="tag hot">Check now</span></p>}
      </div>
      <div className="label">I just checked the laundry and…</div>
      <div className="card">
        {LAUNDRY.map((w) => (
          <form action={logChore} key={w}>
            <input type="hidden" name="kind" value="laundry" />
            <input type="hidden" name="what" value={w} />
            <button className="btn ghost" style={{ marginTop: 8 }}>{w}</button>
          </form>
        ))}
      </div>
      <div className="label">Today&apos;s checks</div>
      <div className="card">
        {log.length ? log.map((r) => (
          <div className="item" key={r.id}>
            <span>{r.what}<br /><small className="note">{first(r)}</small></span>
            <span className="m">{time(r.at)}{(r.staff_id === meId || isManager) && <form action={undoChore}><input type="hidden" name="id" value={r.id} /><button className="linkbtn">Undo</button></form>}</span>
          </div>
        )) : <p style={{ margin: 0 }}>Nothing logged yet.</p>}
      </div>
      <p className="note">Laundry gets checked once an hour. Log every check, even when nothing needed doing.</p>
    </>
  );
}

/** Each stylist tears 60 foils during each shift. Shows who's working today (from Phorest) and who's done. */
function Foils({ log, meId, working }: { log: LogRow[]; meId: string; working: { id: string; first_name: string }[] }) {
  const mine = log.find((r) => r.staff_id === meId);
  const doneBy = new Map(log.map((r) => [r.staff_id, r]));
  return (
    <>
      <div className="card" style={{ marginTop: 10 }}>
        {mine ? (
          <p style={{ margin: 0 }}><span className="tag ok">Done</span> You logged your {FOILS} foils at {time(mine.at)}.{" "}
            <form action={undoChore} style={{ display: "inline" }}><input type="hidden" name="id" value={mine.id} /><button className="linkbtn">Undo</button></form></p>
        ) : (
          <form action={logChore}>
            <input type="hidden" name="kind" value="foils" />
            <p style={{ margin: 0 }}>Tear {FOILS} foils during your shift, then tap below.</p>
            <button className="btn">I tore my {FOILS} foils</button>
          </form>
        )}
      </div>
      <div className="label">Today</div>
      <div className="card">
        {working.length ? working.map((p) => (
          <div className="item" key={p.id}>
            <span>{p.first_name}</span>
            <span className="m">{doneBy.has(p.id) ? `✓ ${time(doneBy.get(p.id)!.at)}` : "Not yet"}</span>
          </div>
        )) : log.map((r) => (
          <div className="item" key={r.id}><span>{first(r)}</span><span className="m">✓ {time(r.at)}</span></div>
        ))}
        {!working.length && !log.length && <p style={{ margin: 0 }}>Nobody has logged foils yet today.</p>}
      </div>
      <p className="note">The list shows stylists with guests on the books today in Phorest.</p>
    </>
  );
}

/** Stylists with appointments today in Phorest (the people who owe foils this shift). */
async function workingToday(sb: Awaited<ReturnType<typeof supabaseServer>>, day: string) {
  try {
    const [appts, { data: staff }] = await Promise.all([
      appointmentsCached(day, day),
      sb.from("staff").select("id, first_name, phorest_staff_id").eq("active", true).neq("role", "support").not("phorest_staff_id", "is", null).order("first_name"),
    ]);
    const on = new Set(appts.filter((a) => a.activationState !== "CANCELED" && !a.deleted).map((a) => a.staffId));
    return (staff ?? []).filter((s) => on.has(s.phorest_staff_id as string)).map((s) => ({ id: s.id as string, first_name: s.first_name as string }));
  } catch {
    return [];
  }
}
