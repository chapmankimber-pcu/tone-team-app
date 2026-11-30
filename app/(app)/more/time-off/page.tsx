import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import Header from "@/components/Header";
import Back from "@/components/Back";
import { getMe, supabaseAdmin, supabaseServer } from "@/lib/supabase/server";
import { shortDay, todayISO } from "@/lib/dates";
import { notify } from "@/lib/push";

// Handbook 2027, section 9. Old requests may still use older names ("Vacation", "Personal", ...).
const KINDS = ["Paid vacation", "Unpaid day", "Sick (same day)", "Bereavement", "Education or class", "Other"];
/** Days that must be made up (handbook 9.2 and 9.4). Bereavement never counts. */
const needsMakeup = (kind: string) => kind === "Unpaid day" || kind === "Personal" || kind.startsWith("Sick");
const WEEK = 7 * 864e5;
/** Handbook 9.1: full years at Tone -> paid vacation weeks. Under 1 year = 0 (Kimber 2026-11-29). */
function vacationWeeks(start: string | null, today: string): number {
  if (!start) return 0;
  const [y1, m1, d1] = start.split("-").map(Number), [y2, m2, d2] = today.split("-").map(Number);
  const years = y2 - y1 - (m2 < m1 || (m2 === m1 && d2 < d1) ? 1 : 0);
  if (years < 1) return 0;
  if (years <= 2) return 1;
  if (years <= 4) return 2;
  if (years === 5) return 4;
  return 4 + (years - 5);
}
/** Handbook 9.3: 8 weeks for vacations or extended leave, 4 weeks for a single shift. */
function shortNotice(kind: string, first: string, last: string, askedOn: string): string | null {
  if (kind.startsWith("Sick") || kind === "Bereavement") return null;
  const lead = Date.parse(first) - Date.parse(askedOn.slice(0, 10));
  const single = first === last;
  if (single && lead < 4 * WEEK) return "Less than 4 weeks' notice";
  if (!single && lead < 8 * WEEK) return "Less than 8 weeks' notice";
  return null;
}
const days = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5) + 1;

async function ask(fd: FormData) {
  "use server";
  const me = await getMe();
  if (!me) return;
  const first = String(fd.get("first")), last = String(fd.get("last") || fd.get("first"));
  if (!first || last < first) redirect("/more/time-off?e=dates");
  const sb = await supabaseServer();
  await sb.from("time_off_requests").insert({
    staff_id: me.id, kind: String(fd.get("kind")), first_day: first, last_day: last,
    guest_help: true, makeup_shift: String(fd.get("makeup") ?? "").trim() || null, note: String(fd.get("note") ?? "").trim() || null,
  });
  await notify({ roles: ["manager"] }, { title: "Time off request", body: `${me.first_name}: ${String(fd.get("kind"))}, ${shortDay(first)}${last !== first ? " – " + shortDay(last) : ""}`, url: "/more/time-off" });
  redirect("/more/time-off?sent=1");
}

async function decide(fd: FormData) {
  "use server";
  const me = await getMe();
  if (me?.role !== "manager") return;
  const sb = await supabaseServer();
  const { data: r } = await sb.from("time_off_requests").update({ status: String(fd.get("status")), decided_by: me.id }).eq("id", String(fd.get("id"))).select("staff_id, first_day, last_day, status").single();
  if (r) await notify({ staffIds: [r.staff_id] }, { title: `Time off ${r.status}`, body: `${shortDay(r.first_day)}${r.last_day !== r.first_day ? " – " + shortDay(r.last_day) : ""}${r.status === "approved" ? ". The front desk will move your guests." : ""}`, url: "/more/time-off" });
  revalidatePath("/more/time-off");
}

async function markMadeUp(fd: FormData) {
  "use server";
  const me = await getMe();
  if (me?.role !== "manager") return;
  const sb = await supabaseServer();
  await sb.from("time_off_requests").update({ made_up: fd.get("v") === "1" }).eq("id", String(fd.get("id")));
  revalidatePath("/more/time-off");
}

async function saveStaff(fd: FormData) {
  "use server";
  const me = await getMe();
  if (me?.role !== "manager") return;
  const start = String(fd.get("start") ?? "") || null;
  const dpw = Number(fd.get("dpw")) || null;
  await supabaseAdmin().from("staff").update({ start_date: start, full_time: fd.get("ft") === "1", days_per_week: dpw && dpw >= 1 && dpw <= 7 ? dpw : null }).eq("id", String(fd.get("id")));
  revalidatePath("/more/time-off");
}

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const me = (await getMe())!;
  const isManager = me.role === "manager";
  const sb = await supabaseServer();
  const year = todayISO().slice(0, 4);
  const [{ data: mine }, { data: all }, { data: owed }, { data: team }, { data: meRow }] = await Promise.all([
    sb.from("time_off_requests").select("id, kind, first_day, last_day, status, guest_help, note, made_up, makeup_shift").eq("staff_id", me.id).order("first_day", { ascending: false }),
    isManager
      ? sb.from("time_off_requests").select("id, kind, first_day, last_day, status, makeup_shift, note, created_at, staff:staff_id(first_name)").gte("last_day", todayISO()).order("first_day")
      : Promise.resolve({ data: null }),
    isManager
      ? sb.from("time_off_requests").select("id, kind, first_day, last_day, makeup_shift, staff:staff_id(first_name)").eq("status", "approved").eq("made_up", false).order("first_day")
      : Promise.resolve({ data: null }),
    isManager
      ? sb.from("staff").select("id, first_name, last_name, start_date, full_time, days_per_week").eq("active", true).order("first_name")
      : Promise.resolve({ data: null }),
    sb.from("staff").select("start_date, full_time, days_per_week").eq("id", me.id).single(),
  ]);
  // Unpaid and sick days still to make up (approved, past or upcoming, not yet marked made up).
  const myOwed = (mine ?? []).filter((r) => r.status === "approved" && needsMakeup(r.kind) && !r.made_up).reduce((a, r) => a + days(r.first_day, r.last_day), 0);
  const owedList = (owed ?? []).filter((r) => needsMakeup(r.kind));
  const vacWeeks = meRow?.full_time ? vacationWeeks(meRow.start_date, todayISO()) : 0;
  const vacDays = meRow?.days_per_week ? vacWeeks * meRow.days_per_week : null;
  const vacUsed = (mine ?? []).filter((r) => r.status !== "declined" && (r.kind === "Paid vacation" || r.kind === "Vacation") && r.first_day.startsWith(year)).reduce((a, r) => a + days(r.first_day, r.last_day), 0);
  const tag = (s: string) => <span className={`tag ${s === "approved" ? "ok" : s === "declined" ? "hot" : "low"}`}>{s[0].toUpperCase() + s.slice(1)}</span>;

  return (
    <>
      <Header title="Time off" sub={myOwed ? `${myOwed} day${myOwed === 1 ? "" : "s"} still to make up` : "Unpaid days are unlimited while your goals are met"} />
      <main>
        <Back />
        {sp.sent && <div className="warn">Request sent. You&apos;ll see the answer here.</div>}
        {sp.e && <div className="warn">The last day can&apos;t be before the first day.</div>}

        {isManager && (
          <>
            <div className="label">Requests to decide</div>
            <div className="card">
              {(all ?? []).filter((r) => r.status === "pending").length ? (all ?? []).filter((r) => r.status === "pending").map((r) => (
                <div className="li" key={r.id}>
                  <div className="tx">
                    <b>{(r.staff as unknown as { first_name: string })?.first_name} · {r.kind}</b>
                    <small>{shortDay(r.first_day)}{r.last_day !== r.first_day ? ` – ${shortDay(r.last_day)}` : ""} · {days(r.first_day, r.last_day)} day(s)</small>
                    {shortNotice(r.kind, r.first_day, r.last_day, r.created_at) && <small><span className="tag hot">{shortNotice(r.kind, r.first_day, r.last_day, r.created_at)}</span></small>}
                    {needsMakeup(r.kind) && !r.makeup_shift && <small>No make-up shift entered yet.</small>}
                    {r.makeup_shift && <small>Make-up shift: {r.makeup_shift}</small>}
                    {r.note && <small>“{r.note}”</small>}
                    <form action={decide}>
                      <input type="hidden" name="id" value={r.id} />
                      <button className="minibtn dark" name="status" value="approved">Approve</button>
                      <button className="minibtn" name="status" value="declined">Decline</button>
                    </form>
                  </div>
                </div>
              )) : <p style={{ margin: 0 }}>Nothing waiting.</p>}
            </div>
            <div className="label">Who&apos;s off (upcoming)</div>
            <div className="card">
              {(all ?? []).filter((r) => r.status === "approved").length ? (all ?? []).filter((r) => r.status === "approved").map((r) => (
                <div className="li" key={r.id}><div className="tx"><b>{(r.staff as unknown as { first_name: string })?.first_name}</b><small>{shortDay(r.first_day)}{r.last_day !== r.first_day ? ` – ${shortDay(r.last_day)}` : ""} · {r.kind}</small></div></div>
              )) : <p style={{ margin: 0 }}>No one yet.</p>}
            </div>
            <div className="label">Days to make up</div>
            <div className="card">
              {owedList.length ? owedList.map((r) => (
                <div className="li" key={r.id}>
                  <div className="tx">
                    <b>{(r.staff as unknown as { first_name: string })?.first_name} · {r.kind}</b>
                    <small>{shortDay(r.first_day)}{r.last_day !== r.first_day ? ` – ${shortDay(r.last_day)}` : ""} · {days(r.first_day, r.last_day)} day(s)</small>
                    <small>{r.makeup_shift ? `Make-up: ${r.makeup_shift}` : "No make-up shift yet"}</small>
                  </div>
                  <form action={markMadeUp}><input type="hidden" name="id" value={r.id} /><button className="minibtn dark" name="v" value="1">Made up</button></form>
                </div>
              )) : <p style={{ margin: 0 }}>Nothing owed.</p>}
            </div>
            <details className="card" style={{ marginTop: 16 }}>
              <summary style={{ cursor: "pointer" }}><b>Hire dates, full-time and days per week</b> <small className="note">(paid vacation is figured from these)</small></summary>
              {(team ?? []).filter((p) => p.first_name !== "Test").map((p) => (
                <form action={saveStaff} key={p.id} className="row2" style={{ alignItems: "end", marginTop: 10 }}>
                  <input type="hidden" name="id" value={p.id} />
                  <div><label style={{ marginTop: 0 }}>{p.first_name} {p.last_name}</label><input type="date" name="start" defaultValue={p.start_date ?? ""} /></div>
                  <div style={{ display: "flex", gap: 6 }}>
                    <select name="ft" defaultValue={p.full_time ? "1" : "0"}><option value="1">Full-time</option><option value="0">Part-time</option></select>
                    <input name="dpw" type="number" min={1} max={7} defaultValue={p.days_per_week ?? ""} placeholder="days/wk" style={{ width: 70 }} />
                    <button className="minibtn dark">Save</button>
                  </div>
                </form>
              ))}
            </details>
          </>
        )}

        <div className="label">My time off this year</div>
        <div className="card">
          {meRow?.full_time ? (
            vacWeeks ? (
              <p style={{ margin: 0 }}><b>Paid vacation:</b> {vacDays !== null ? `${Math.max(0, vacDays - vacUsed)} of ${vacDays} days left` : `${vacWeeks} week${vacWeeks === 1 ? "" : "s"} (${vacUsed} day${vacUsed === 1 ? "" : "s"} requested)`}</p>
            ) : <p style={{ margin: 0 }}><b>Paid vacation</b> starts after your first full year at Tone.</p>
          ) : <p style={{ margin: 0 }}><b>Paid vacation</b> is for full-time team members.</p>}
          <p style={{ margin: "6px 0 0" }}><b>To make up:</b> {myOwed ? `${myOwed} day${myOwed === 1 ? "" : "s"}` : "nothing right now"}</p>
        </div>

        <div className="label">Ask for time off</div>
        <form action={ask} className="card">
          <label htmlFor="k" style={{ marginTop: 0 }}>Type</label>
          <select id="k" name="kind">{KINDS.map((k) => <option key={k}>{k}</option>)}</select>
          <div className="row2">
            <div><label htmlFor="f">First day</label><input id="f" name="first" type="date" min={todayISO()} required /></div>
            <div><label htmlFor="l">Last day</label><input id="l" name="last" type="date" min={todayISO()} /></div>
          </div>
          <div className="warn">Ask at least 8 weeks ahead for a vacation or extended leave, and 4 weeks ahead for a single shift. Every unpaid or sick day must be made up: check the station schedule and enter your make-up shift (sick days: the next available Saturday, or a weekday you don&apos;t normally work if you work Saturdays). The front desk moves any booked guests.</div>
          <label htmlFor="mk">Make-up shift (if needed)</label>
          <input id="mk" name="makeup" placeholder="e.g. Sat Dec 12, 9 to 3, station 4" />
          <label htmlFor="n">Note (optional)</label>
          <textarea id="n" name="note" rows={2} />
          <label className="check"><input type="checkbox" required /> I understand this request needs approval and isn&apos;t guaranteed.</label>
          <button className="btn">Send request</button>
        </form>

        <div className="label">My requests</div>
        <div className="card">
          {mine && mine.length ? mine.map((r) => (
            <div className="li" key={r.id}>
              <div className="tx"><b>{r.kind}</b><small>{shortDay(r.first_day)}{r.last_day !== r.first_day ? ` – ${shortDay(r.last_day)}` : ""} · {days(r.first_day, r.last_day)} day(s)</small>{r.status === "approved" && needsMakeup(r.kind) && <small>{r.made_up ? "Made up ✓" : r.makeup_shift ? `Make-up: ${r.makeup_shift}` : "Needs a make-up shift"}</small>}</div>
              {tag(r.status)}
            </div>
          )) : <p style={{ margin: 0 }}>No requests yet.</p>}
        </div>
        <p className="note">Bereavement never counts against your time off. Sick and unpaid days count until they are made up, then you earn them back. Full rules: More › Handbook, section 9.{vacUsed ? ` Paid vacation requested in ${year}: ${vacUsed} day(s).` : ""}</p>
      </main>
    </>
  );
}
