import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import Header from "@/components/Header";
import Back from "@/components/Back";
import { getMe, supabaseServer } from "@/lib/supabase/server";
import { shortDay, todayISO } from "@/lib/dates";
import { notify } from "@/lib/push";

const KINDS = ["Vacation", "Personal", "Sick (same day)", "Education or class", "Family or bereavement", "Other"];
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

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const me = (await getMe())!;
  const isManager = me.role === "manager";
  const sb = await supabaseServer();
  const year = todayISO().slice(0, 4);
  const [{ data: mine }, { data: staffRow }, { data: all }] = await Promise.all([
    sb.from("time_off_requests").select("id, kind, first_day, last_day, status, guest_help, note").eq("staff_id", me.id).order("first_day", { ascending: false }),
    sb.from("staff").select("time_off_days").eq("id", me.id).single(),
    isManager
      ? sb.from("time_off_requests").select("id, kind, first_day, last_day, status, makeup_shift, note, staff:staff_id(first_name)").gte("last_day", todayISO()).order("first_day")
      : Promise.resolve({ data: null }),
  ]);
  const allowance = staffRow?.time_off_days as number | null;
  const used = (mine ?? []).filter((r) => r.status !== "declined" && r.first_day.startsWith(year)).reduce((a, r) => a + days(r.first_day, r.last_day), 0);
  const tag = (s: string) => <span className={`tag ${s === "approved" ? "ok" : s === "declined" ? "hot" : "low"}`}>{s[0].toUpperCase() + s.slice(1)}</span>;

  return (
    <>
      <Header title="Time off" sub={allowance === null ? "Unlimited days while goals are met" : `${Math.max(0, allowance - used)} of ${allowance} unpaid days left in ${year}`} />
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
          </>
        )}

        <div className="label">Ask for time off</div>
        <form action={ask} className="card">
          <label htmlFor="k" style={{ marginTop: 0 }}>Type</label>
          <select id="k" name="kind">{KINDS.map((k) => <option key={k}>{k}</option>)}</select>
          <div className="row2">
            <div><label htmlFor="f">First day</label><input id="f" name="first" type="date" min={todayISO()} required /></div>
            <div><label htmlFor="l">Last day</label><input id="l" name="last" type="date" min={todayISO()} /></div>
          </div>
          <div className="warn">Check the current station schedule and select a make-up shift if necessary. The front desk moves any booked guests.</div>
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
              <div className="tx"><b>{r.kind}</b><small>{shortDay(r.first_day)}{r.last_day !== r.first_day ? ` – ${shortDay(r.last_day)}` : ""} · {days(r.first_day, r.last_day)} day(s)</small></div>
              {tag(r.status)}
            </div>
          )) : <p style={{ margin: 0 }}>No requests yet.</p>}
        </div>
        <p className="note">Days left counts every calendar day in a request (pending or approved) this year.</p>
      </main>
    </>
  );
}
