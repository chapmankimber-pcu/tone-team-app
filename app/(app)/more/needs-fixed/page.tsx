import { revalidatePath } from "next/cache";
import Header from "@/components/Header";
import Back from "@/components/Back";
import { getMe, supabaseServer } from "@/lib/supabase/server";
import { stamp } from "@/lib/dates";
import { notify } from "@/lib/push";

const LABEL: Record<string, string> = { open: "Reported", in_progress: "In progress", fixed: "Fixed" };

async function report(fd: FormData) {
  "use server";
  const me = await getMe();
  const what = String(fd.get("what") ?? "").trim();
  if (!me || !what) return;
  const sb = await supabaseServer();
  await sb.from("fix_requests").insert({ what, reported_by: me.id });
  await notify({ roles: ["manager", "support"] }, { title: "Needs fixed", body: `${me.first_name}: ${what}`, url: "/more/needs-fixed" });
  revalidatePath("/more/needs-fixed");
}
async function setStatus(fd: FormData) {
  "use server";
  const me = await getMe();
  if (!me || me.role === "stylist") return;
  const sb = await supabaseServer();
  await sb.from("fix_requests").update({ status: String(fd.get("status")) }).eq("id", String(fd.get("id")));
  revalidatePath("/more/needs-fixed");
}

export default async function Page() {
  const me = (await getMe())!;
  const canUpdate = me.role !== "stylist";
  const sb = await supabaseServer();
  const since = new Date(Date.now() - 30 * 864e5).toISOString();
  const { data: list } = await sb.from("fix_requests").select("id, what, status, created_at, staff:reported_by(first_name)").or(`status.neq.fixed,created_at.gte.${since}`).order("created_at", { ascending: false });
  return (
    <>
      <Header title="Needs fixed" sub="Report it once; we track it to done" />
      <main>
        <Back />
        <form action={report} className="card">
          <label htmlFor="w" style={{ marginTop: 0 }}>What needs fixing?</label>
          <input id="w" name="what" placeholder="e.g. Station 4 dryer cuts out" required />
          <button className="btn">Report it</button>
        </form>
        <div className="label">Open and recent</div>
        <div className="card">
          {list && list.length ? list.map((r) => (
            <div className={`li ${r.status === "fixed" ? "off" : ""}`} key={r.id}>
              <div className="tx">
                <b>{r.what}</b>
                <small>Reported by {(r.staff as unknown as { first_name: string } | null)?.first_name ?? "someone"} · {stamp(r.created_at)}</small>
                {canUpdate && r.status !== "fixed" && (
                  <form action={setStatus}>
                    <input type="hidden" name="id" value={r.id} />
                    {r.status === "open" && <button className="minibtn" name="status" value="in_progress">Mark in progress</button>}
                    <button className="minibtn dark" name="status" value="fixed">Mark fixed</button>
                  </form>
                )}
              </div>
              <span className={`tag ${r.status === "fixed" ? "ok" : r.status === "open" ? "hot" : "low"}`}>{LABEL[r.status]}</span>
            </div>
          )) : <p style={{ margin: 0 }}>Nothing reported. 🎉</p>}
        </div>
        <p className="note">Fixed items drop off after 30 days.{canUpdate ? "" : " Kimber and the front desk update the status."}</p>
      </main>
    </>
  );
}
