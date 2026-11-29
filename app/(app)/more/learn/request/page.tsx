import Header from "@/components/Header";
import Back from "@/components/Back";
import { getMe, supabaseServer } from "@/lib/supabase/server";
import { allowanceFor, money } from "@/lib/allowance";
import { stamp } from "@/lib/dates";
import { sendRequest, withdrawRequest } from "./actions";

type R = { id: string; class_name: string; provider: string | null; starts_on: string | null; cost: number; travel_cost: number; status: string; approved_amount: number | null; review_note: string | null; created_at: string };
const LABEL: Record<string, [string, string]> = { pending: ["Waiting on Kimber", "low"], approved: ["Approved", "ok"], declined: ["Not this time", "hot"], withdrawn: ["Withdrawn", ""] };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const me = (await getMe())!;
  const sb = await supabaseServer();
  const [a, { data }] = await Promise.all([
    allowanceFor(me.id),
    sb.from("learn_requests").select("id, class_name, provider, starts_on, cost, travel_cost, status, approved_amount, review_note, created_at").eq("staff_id", me.id).order("created_at", { ascending: false }).limit(20),
  ]);
  const mine = (data ?? []) as R[];
  return (
    <>
      <Header title="Request a class" sub="Outside education, approved by Kimber" />
      <main>
        <Back href="/more/learn" label="Learn" />
        {sp.sent && <p className="okmsg">Sent. Kimber gets a notification and you&apos;ll get one when she decides.</p>}
        {sp.e && <p className="warn">{sp.e === "name" ? "Add the class name." : "That didn't save. Try again."}</p>}

        {a.notYet ? (
          <div className="card"><small className="soft">Education allowance</small><p style={{ margin: "4px 0 0" }}>Your allowance starts fresh on January 1, 2027: 1% of your services and retail, building as you earn. You can still request classes now, and Kimber decides.</p></div>
        ) : (
        <div className="card">
          <small className="soft">Your {a.year} education allowance</small>
          <div className="big-num">{money(a.left)} <small className="soft" style={{ font: "400 16px var(--sans)" }}>left</small></div>
          <small className="soft">1% of your {money(a.revenue)} in sales this year = {money(a.earned)}. {money(a.approved)} approved so far{a.pending ? `, ${money(a.pending)} waiting` : ""}.</small>
          {a.since && a.since > `${a.year}-01-15` && <p className="note" style={{ margin: "6px 0 0" }}>Sales in the app start {a.since}, so this may be low until earlier sales are loaded.</p>}
        </div>
        )}

        <div className="label">New request</div>
        <form action={sendRequest} className="card mform">
          <label>Class or event<input name="class_name" required placeholder="Davines Color Lab, Blonde Chronicles live class…" /></label>
          <label>Who&apos;s teaching it<input name="provider" /></label>
          <label>Link<input name="url" type="url" placeholder="https://" /></label>
          <div className="row2">
            <label>Starts<input name="starts_on" type="date" /></label>
            <label>Ends<input name="ends_on" type="date" /></label>
          </div>
          <div className="row2">
            <label>Class cost ($)<input name="cost" inputMode="decimal" required placeholder="0" /></label>
            <label>Travel and hotel ($)<input name="travel_cost" inputMode="decimal" placeholder="0" /></label>
          </div>
          <label>Hours away from your book<input name="hours_off" inputMode="decimal" placeholder="8" /></label>
          <label>Why this class, and how will you use it behind the chair?<textarea name="why" rows={4} required /></label>
          <button className="btn">Send to Kimber</button>
        </form>

        {mine.length > 0 && (
          <>
            <div className="label">My requests</div>
            <div className="card" style={{ padding: "4px 16px" }}>
              {mine.map((r) => (
                <div key={r.id} className="li">
                  <span className="tx">
                    <b>{r.class_name}</b>
                    <small>{r.starts_on ?? stamp(r.created_at).split(",")[0]} · {money(r.status === "approved" ? Number(r.approved_amount) : Number(r.cost) + Number(r.travel_cost))}{r.review_note ? ` · "${r.review_note}"` : ""}</small>
                  </span>
                  <span className="acts">
                    <span className={`tag ${LABEL[r.status][1]}`}>{LABEL[r.status][0]}</span>
                    {r.status === "pending" && <form action={withdrawRequest}><input type="hidden" name="id" value={r.id} /><button className="minibtn">Withdraw</button></form>}
                  </span>
                </div>
              ))}
            </div>
          </>
        )}
        <p className="note">Your allowance is 1% of your services and retail (before tax) since January 1, and it resets each January.</p>
      </main>
    </>
  );
}
