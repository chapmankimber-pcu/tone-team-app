import { redirect } from "next/navigation";
import Header from "@/components/Header";
import Back from "@/components/Back";
import { getMe, supabaseServer } from "@/lib/supabase/server";
import { stamp } from "@/lib/dates";
import { notify } from "@/lib/push";

const QS = [
  ["focus", "What would you like to focus on?", "Schedule, price increases, service menu, new ideas"],
  ["well", "What's going well overall?", "Schedule, hours, services, relationships"],
  ["working", "Three things working in your business", ""],
  ["struggle", "Where are you struggling, and what do you think is causing it?", ""],
  ["next30", "What are you willing to do in the next 30 days?", ""],
] as const;

async function send(fd: FormData) {
  "use server";
  const me = await getMe();
  if (!me) return;
  const topics = QS.map(([k, q]) => { const a = String(fd.get(k) ?? "").trim(); return a ? `${q}\n${a}` : ""; }).filter(Boolean).join("\n\n");
  const sb = await supabaseServer();
  await sb.from("one_on_one_requests").insert({ staff_id: me.id, meet: String(fd.get("meet")), topics: topics || null });
  await notify({ roles: ["manager"] }, { title: "1:1 request", body: `${me.first_name} would like a 1:1 (${String(fd.get("meet"))})`, url: "/more/one-on-one" });
  redirect("/more/one-on-one?sent=1");
}

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const me = (await getMe())!;
  const isManager = me.role === "manager";
  const sb = await supabaseServer();
  const { data: list } = isManager
    ? await sb.from("one_on_one_requests").select("id, meet, topics, created_at, staff:staff_id(first_name)").order("created_at", { ascending: false }).limit(30)
    : { data: null };
  return (
    <>
      <Header title="Request a 1:1" sub="Only Kimber sees your answers" />
      <main>
        <Back />
        {sp.sent && <div className="warn">Sent to Kimber. She&apos;ll reach out to set a time.</div>}
        {isManager && (
          <>
            <div className="label">Requests</div>
            <div className="card">
              {list && list.length ? list.map((r) => (
                <details key={r.id} className="li" style={{ display: "block" }}>
                  <summary><b>{(r.staff as unknown as { first_name: string })?.first_name}</b> · {r.meet} <small className="note" style={{ margin: 0 }}>{stamp(r.created_at)}</small></summary>
                  <p style={{ whiteSpace: "pre-wrap", fontSize: 14 }}>{r.topics ?? "No notes."}</p>
                </details>
              )) : <p style={{ margin: 0 }}>No requests yet.</p>}
            </div>
          </>
        )}
        <form action={send} className="card" style={{ marginTop: 12 }}>
          <label htmlFor="m" style={{ marginTop: 0 }}>How would you like to meet?</label>
          <select id="m" name="meet"><option>In person</option><option>FaceTime</option></select>
          {QS.map(([k, q, ph]) => (
            <div key={k}><label htmlFor={k}>{q}</label><textarea id={k} name={k} rows={3} placeholder={ph} /></div>
          ))}
          <button className="btn">Send to Kimber</button>
        </form>
      </main>
    </>
  );
}
