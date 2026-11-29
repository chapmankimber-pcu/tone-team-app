import { redirect } from "next/navigation";
import Header from "@/components/Header";
import Back from "@/components/Back";
import { getMe, supabaseServer } from "@/lib/supabase/server";
import { allowanceFor, money } from "@/lib/allowance";
import { stamp } from "@/lib/dates";
import { decideRequest } from "../request/actions";

type R = { id: string; staff_id: string; class_name: string; provider: string | null; url: string | null; starts_on: string | null; ends_on: string | null; cost: number; travel_cost: number; hours_off: number | null; why: string | null; status: string; approved_amount: number | null; review_note: string | null; created_at: string };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const me = await getMe();
  if (me?.role !== "manager") redirect("/more/learn");
  const sb = await supabaseServer();
  const [{ data }, { data: staff }] = await Promise.all([
    sb.from("learn_requests").select("*").neq("status", "withdrawn").order("created_at", { ascending: false }).limit(60),
    sb.from("staff").select("id, first_name").eq("active", true),
  ]);
  const all = (data ?? []) as R[];
  const name = new Map((staff ?? []).map((p) => [p.id as string, p.first_name as string]));
  const open = all.filter((r) => r.status === "pending");
  const done = all.filter((r) => r.status !== "pending");
  const allow = new Map(await Promise.all([...new Set(open.map((r) => r.staff_id))].map(async (id) => [id, await allowanceFor(id)] as const)));
  return (
    <>
      <Header title="Class requests" sub="Outside education" />
      <main>
        <Back href="/more/learn" label="Learn" />
        {sp.saved && <p className="okmsg">Saved. They got a notification.</p>}
        <div className="label">Waiting on you ({open.length})</div>
        {open.length ? open.map((r) => {
          const a = allow.get(r.staff_id)!;
          const total = Number(r.cost) + Number(r.travel_cost);
          return (
            <div key={r.id} className="card" style={{ marginBottom: 10 }}>
              <b>{name.get(r.staff_id)} · {r.class_name}</b>
              <small className="soft" style={{ display: "block" }}>{[r.provider, r.starts_on && `${r.starts_on}${r.ends_on && r.ends_on !== r.starts_on ? ` to ${r.ends_on}` : ""}`, r.hours_off && `${r.hours_off} hrs off the book`].filter(Boolean).join(" · ")}</small>
              {r.url && <a className="mini" href={r.url} target="_blank" rel="noreferrer">Open class page ›</a>}
              <p style={{ margin: "8px 0" }}>Class {money(Number(r.cost))}{Number(r.travel_cost) ? ` + travel ${money(Number(r.travel_cost))}` : ""} = <b>{money(total)}</b>. {a.notYet ? "Allowances start January 1, 2027." : <>{name.get(r.staff_id)} has <b>{money(a.left)}</b> left this year{total > a.left ? " (this is over)" : ""}.</>}</p>
              {r.why && <p className="note" style={{ whiteSpace: "pre-wrap", margin: "0 0 8px" }}>&ldquo;{r.why}&rdquo;</p>}
              <form action={decideRequest} className="mform">
                <input type="hidden" name="id" value={r.id} />
                <div className="row2">
                  <label>Tone covers ($)<input name="approved_amount" inputMode="decimal" defaultValue={total.toFixed(0)} /></label>
                  <label>Note to them<input name="note" placeholder="Optional" /></label>
                </div>
                <div className="row2">
                  <button className="btn" name="decision" value="approved">Approve</button>
                  <button className="btn ghost" name="decision" value="declined">Not this time</button>
                </div>
              </form>
            </div>
          );
        }) : <div className="card"><p style={{ margin: 0 }}>Nothing waiting.</p></div>}
        {done.length > 0 && (
          <>
            <div className="label">Decided</div>
            <div className="card" style={{ padding: "4px 16px" }}>
              {done.map((r) => (
                <div key={r.id} className="li">
                  <span className="tx"><b>{name.get(r.staff_id)} · {r.class_name}</b><small>{stamp(r.created_at).split(",")[0]}{r.status === "approved" ? ` · ${money(Number(r.approved_amount))}` : ""}{r.review_note ? ` · "${r.review_note}"` : ""}</small></span>
                  <span className={`tag ${r.status === "approved" ? "ok" : "hot"}`}>{r.status === "approved" ? "Approved" : "Not this time"}</span>
                </div>
              ))}
            </div>
          </>
        )}
      </main>
    </>
  );
}
