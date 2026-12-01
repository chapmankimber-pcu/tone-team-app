import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import Header from "@/components/Header";
import Back from "@/components/Back";
import { getMe, supabaseAdmin, supabaseServer } from "@/lib/supabase/server";
import { shortDay, todayISO } from "@/lib/dates";
import { notify } from "@/lib/push";
import { openDays } from "@/lib/focus";
import TimeOffType from "@/components/TimeOffType";

// Handbook 2027, section 9. Old requests may still use older names ("Vacation", "Personal", ...).
const KINDS = ["Paid vacation", "Unpaid day", "Sick (same day)", "Bereavement", "Education or class", "Other"];
/** Unpaid days off allowance. Paid vacation is separate; bereavement and class days never count (Kimber 2026-12-01). */
const counts = (kind: string) => !["Bereavement", "Education or class", "Paid vacation", "Vacation"].includes(kind);
/**
 * Unpaid days off per year (Kimber 2026-12-01): under 3 years 14, 3 to 5 years 21, 6+ years 31.
 * Flexible while service, retail and guest count goals are met. Full-time paid vacation is separate.
 * Any day can be earned back with a make-up shift; past the allowance, a make-up shift is required.
 */
function allowanceDays(start: string | null, today: string): number | null {
  const years = fullYears(start, today);
  if (years < 3) return 14;
  if (years < 6) return 21;
  return 31;
}
function fullYears(start: string | null, today: string) {
  if (!start) return 0;
  const [y1, m1, d1] = start.split("-").map(Number), [y2, m2, d2] = today.split("-").map(Number);
  return y2 - y1 - (m2 < m1 || (m2 === m1 && d2 < d1) ? 1 : 0);
}
/** Salon open days in a request (Tue-Fri, every other Saturday, minus closures). At least 1. */
const offDays = (a: string, b: string) => Math.max(1, openDays(a, b));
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
  const year = todayISO().slice(0, 4), nextYear = String(Number(year) + 1);
  const [{ data: mine }, { data: all }, { data: owed }, { data: team }, { data: meRow }, { data: yearAll }] = await Promise.all([
    sb.from("time_off_requests").select("id, kind, first_day, last_day, status, guest_help, note, made_up, makeup_shift").eq("staff_id", me.id).order("first_day", { ascending: false }),
    isManager
      ? sb.from("time_off_requests").select("id, staff_id, kind, first_day, last_day, status, makeup_shift, note, created_at, staff:staff_id(first_name)").gte("last_day", todayISO()).order("first_day")
      : Promise.resolve({ data: null }),
    isManager
      ? sb.from("time_off_requests").select("id, kind, first_day, last_day, makeup_shift, staff:staff_id(first_name)").eq("status", "approved").eq("made_up", false).order("first_day")
      : Promise.resolve({ data: null }),
    isManager
      ? sb.from("staff").select("id, first_name, last_name, start_date, full_time, days_per_week").eq("active", true).order("first_name")
      : Promise.resolve({ data: null }),
    sb.from("staff").select("start_date, full_time, days_per_week").eq("id", me.id).single(),
    isManager
      ? sb.from("time_off_requests").select("staff_id, kind, first_day, last_day, status, made_up").gte("first_day", `${year}-01-01`).lte("first_day", `${nextYear}-12-31`)
      : Promise.resolve({ data: null }),
  ]);
  // Managers: each person's days left per year. Approved days come off; pending shown separately.
  // Unpaid days and paid vacation are tracked separately (Kimber 2026-12-01).
  const isVac = (k: string) => k === "Paid vacation" || k === "Vacation";
  const leftFor = (p: { id: string; start_date: string | null; full_time: boolean | null; days_per_week: number | null }, yr: string) => {
    const rs = (yearAll ?? []).filter((r) => r.staff_id === p.id && r.first_day.startsWith(yr) && !r.made_up);
    const d = (st: string, vac: boolean) => rs.filter((r) => r.status === st && (vac ? isVac(r.kind) : counts(r.kind))).reduce((a, r) => a + offDays(r.first_day, r.last_day), 0);
    const asOf = yr === year ? todayISO() : `${yr}-01-01`;
    const allowN = allowanceDays(p.start_date, asOf) ?? 0, usedN = d("approved", false);
    const vacN = p.full_time && p.days_per_week ? vacationWeeks(p.start_date, asOf) * p.days_per_week : null;
    return { allowN, usedN, waitN: d("pending", false), leftN: allowN - usedN, vacN, vacUsed: d("approved", true), vacWait: d("pending", true), any: rs.length > 0 };
  };
  const staffById = new Map((team ?? []).map((p) => [p.id, p]));
  // Days come off the allowance when approved (Kimber 2026-12-01). Pending shown separately.
  // Bereavement, class and paid vacation don't count; a made-up day is earned back.
  const allow = allowanceDays(meRow?.start_date ?? null, todayISO());
  const sum = (st: string) => (mine ?? []).filter((r) => r.status === st && counts(r.kind) && !r.made_up && r.first_day.startsWith(year)).reduce((a, r) => a + offDays(r.first_day, r.last_day), 0);
  const used = sum("approved"), waiting = sum("pending");
  const over = allow === null ? 0 : Math.max(0, used - allow);
  // Managers: approved requests with a make-up shift entered that hasn't been marked worked yet.
  const owedList = (owed ?? []).filter((r) => r.makeup_shift);
  const vacWeeks = meRow?.full_time ? vacationWeeks(meRow.start_date, todayISO()) : 0;
  const vacDays = meRow?.days_per_week ? vacWeeks * meRow.days_per_week : null;
  const vacUsed = (mine ?? []).filter((r) => r.status === "approved" && (r.kind === "Paid vacation" || r.kind === "Vacation") && r.first_day.startsWith(year)).reduce((a, r) => a + offDays(r.first_day, r.last_day), 0);
  // My requests that fall next year (e.g. booked in December for January on).
  const mineNext = (mine ?? []).filter((r) => r.first_day.startsWith(nextYear) && !r.made_up && r.status !== "declined");
  const nd = (vac: boolean, st: string) => mineNext.filter((r) => r.status === st && (vac ? isVac(r.kind) : counts(r.kind))).reduce((a, r) => a + offDays(r.first_day, r.last_day), 0);
  const nAllow = allowanceDays(meRow?.start_date ?? null, `${nextYear}-01-01`) ?? 0;
  const nVac = meRow?.full_time && meRow?.days_per_week ? vacationWeeks(meRow.start_date, `${nextYear}-01-01`) * meRow.days_per_week : null;
  const tag = (s: string) => <span className={`tag ${s === "approved" ? "ok" : s === "declined" ? "hot" : "low"}`}>{s[0].toUpperCase() + s.slice(1)}</span>;

  return (
    <>
      <Header title="Time off" sub={allow === null ? "" : over ? `${over} unpaid day${over === 1 ? "" : "s"} over your allowance` : `${allow - used} of ${allow} unpaid days off left in ${year}`} />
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
                    <small>{shortDay(r.first_day)}{r.last_day !== r.first_day ? ` – ${shortDay(r.last_day)}` : ""} · {counts(r.kind) ? `${offDays(r.first_day, r.last_day)} day(s) off` : "doesn't count"}</small>
                    {staffById.has(r.staff_id) && (() => { const a = leftFor(staffById.get(r.staff_id)!, r.first_day.slice(0, 4)); const yr = r.first_day.slice(0, 4);
                      if (isVac(r.kind)) return a.vacN !== null ? <small>{a.vacN - a.vacUsed} of {a.vacN} paid vacation days left in {yr} before this</small> : null;
                      if (!counts(r.kind)) return null;
                      return <small>{a.leftN >= 0 ? `${a.leftN} of ${a.allowN} unpaid days left in ${yr} before this` : `${-a.leftN} over the ${yr} allowance already`}</small>; })()}
                    {shortNotice(r.kind, r.first_day, r.last_day, r.created_at) && <small><span className="tag hot">{shortNotice(r.kind, r.first_day, r.last_day, r.created_at)}</span></small>}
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
            <div className="label">Days off left</div>
            <div className="card">
              {(team ?? []).filter((p) => p.first_name !== "Test").map((p) => (
                <div className="li" key={p.id}><div className="tx"><b>{p.first_name}</b>
                  {[year, nextYear].map((yr) => {
                    const a = leftFor(p, yr);
                    if (yr === nextYear && !a.any) return null;
                    return (
                      <small key={yr}>{yr}: unpaid {a.leftN >= 0 ? `${a.leftN} of ${a.allowN} left` : `${-a.leftN} over (${a.allowN} allowed)`}{a.waitN ? `, ${a.waitN} waiting` : ""}
                        {a.vacN !== null ? ` · paid vacation ${a.vacN - a.vacUsed} of ${a.vacN} left${a.vacWait ? `, ${a.vacWait} waiting` : ""}` : ""}</small>
                    );
                  })}
                </div></div>
              ))}
              <p className="note" style={{ margin: "6px 0 0" }}>Approved days come off. Unpaid days and paid vacation are separate. Bereavement, class days and made-up days don&apos;t count. Days count toward the year they fall in.</p>
            </div>
            <div className="label">Make-up shifts to confirm</div>
            <div className="card">
              {owedList.length ? owedList.map((r) => (
                <div className="li" key={r.id}>
                  <div className="tx">
                    <b>{(r.staff as unknown as { first_name: string })?.first_name} · {r.kind}</b>
                    <small>{shortDay(r.first_day)}{r.last_day !== r.first_day ? ` – ${shortDay(r.last_day)}` : ""} · {counts(r.kind) ? `${offDays(r.first_day, r.last_day)} day(s) off` : "doesn't count"}</small>
                    <small>{r.makeup_shift ? `Make-up: ${r.makeup_shift}` : "No make-up shift yet"}</small>
                  </div>
                  <form action={markMadeUp}><input type="hidden" name="id" value={r.id} /><button className="minibtn dark" name="v" value="1">Made up</button></form>
                </div>
              )) : <p style={{ margin: 0 }}>Nothing owed.</p>}
            </div>
            <details className="card" style={{ marginTop: 16 }}>
              <summary style={{ cursor: "pointer" }}><b>Hire dates, full-time and days per week</b> <small className="note">(paid vacation is figured from these)</small></summary>
              {(team ?? []).filter((p) => p.first_name !== "Test").map((p) => (
                <form action={saveStaff} key={p.id} className="tos" >
                  <input type="hidden" name="id" value={p.id} />
                  <b>{p.first_name} {p.last_name}</b>
                  <div className="tos-row">
                    <label>Hired<input type="date" name="start" defaultValue={p.start_date ?? ""} /></label>
                    <label>Status<select name="ft" defaultValue={p.full_time ? "1" : "0"}><option value="1">Full-time</option><option value="0">Part-time</option></select></label>
                    <label>Days/wk<input name="dpw" type="number" inputMode="numeric" min={1} max={7} defaultValue={p.days_per_week ?? ""} /></label>
                  </div>
                  <button className="minibtn dark">Save {p.first_name}</button>
                </form>
              ))}
            </details>
          </>
        )}

        <div className="label">My time off this year</div>
        <div className="card">
          <p style={{ margin: 0 }}><b>Unpaid days off:</b> {allow === null ? "" : `${Math.max(0, allow - used)} of ${allow} left (${used} approved${waiting ? `, ${waiting} waiting for approval` : ""})`}</p>
          <p className="note" style={{ margin: "4px 0 0" }}>Flexible while you&apos;re meeting your service, retail and guest count goals.</p>
          {mineNext.length > 0 && (
            <p style={{ margin: "6px 0 0" }}><b>{nextYear}:</b> unpaid {nAllow - nd(false, "approved")} of {nAllow} left{nd(false, "pending") ? `, ${nd(false, "pending")} waiting` : ""}
              {nVac !== null ? ` · paid vacation ${nVac - nd(true, "approved")} of ${nVac} left${nd(true, "pending") ? `, ${nd(true, "pending")} waiting` : ""}` : ""}</p>
          )}
          {meRow?.full_time ? (
            vacWeeks ? (
              <p style={{ margin: "6px 0 0" }}><b>Paid vacation:</b> {vacDays !== null ? `${Math.max(0, vacDays - vacUsed)} of ${vacDays} days left` : `${vacWeeks} week${vacWeeks === 1 ? "" : "s"}`}, separate from your unpaid days.</p>
            ) : <p style={{ margin: "6px 0 0" }}>Paid vacation starts after your first full year at Tone.</p>
          ) : null}
          {over > 0
            ? <p style={{ margin: "6px 0 0" }}>You&apos;re {over} day{over === 1 ? "" : "s"} past your allowance. Add a make-up shift to a request to earn {over === 1 ? "it" : "them"} back.</p>
            : <p style={{ margin: "6px 0 0" }}>Want a day back? Add a make-up shift to any request. Once you work it, that day is earned back.</p>}
        </div>

        <div className="label">Ask for time off</div>
        <form action={ask} className="card">
          <label htmlFor="k" style={{ marginTop: 0 }}>Type</label>
          <TimeOffType kinds={meRow?.full_time ? KINDS : KINDS.filter((k) => k !== "Paid vacation")} />
          <div className="row2">
            <div><label htmlFor="f">First day</label><input id="f" name="first" type="date" min={todayISO()} required /></div>
            <div><label htmlFor="l">Last day</label><input id="l" name="last" type="date" min={todayISO()} /></div>
          </div>
          <label htmlFor="mk">Make-up shift (optional: earns this day back)</label>
          <input id="mk" name="makeup" placeholder="e.g. Sat Dec 12, 9 to 3, station 4" />
          <label htmlFor="n">Note (optional)</label>
          <textarea id="n" name="note" rows={2} />
          <label className="check"><input type="checkbox" required /> I know Kimber will review this and get back to me.</label>
          <button className="btn">Send request</button>
        </form>

        <div className="label">My requests</div>
        <div className="card">
          {mine && mine.length ? mine.map((r) => (
            <div className="li" key={r.id}>
              <div className="tx"><b>{r.kind}</b><small>{shortDay(r.first_day)}{r.last_day !== r.first_day ? ` – ${shortDay(r.last_day)}` : ""} · {counts(r.kind) ? `${offDays(r.first_day, r.last_day)} day(s) off` : "doesn't count"}</small>{r.made_up ? <small>Made up ✓ (day earned back)</small> : r.makeup_shift ? <small>Make-up: {r.makeup_shift}</small> : null}</div>
              {tag(r.status)}
            </div>
          )) : <p style={{ margin: 0 }}>No requests yet.</p>}
        </div>
        <p className="note">Unpaid days count the days the salon is open. Paid vacation, bereavement and class days don&apos;t count against them. Salon Support moves any guests booked on your day off.</p>
      </main>
    </>
  );
}
