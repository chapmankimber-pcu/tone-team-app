import { revalidatePath } from "next/cache";
import { getMe, supabaseServer } from "@/lib/supabase/server";
import { todayISO } from "@/lib/dates";

// Train the Team is Feb 8, 2027; topic ideas are due Dec 23, 2026, then the card disappears (Kimber 2026-11-30).
export const TOPICS_DUE = "2026-12-23";

async function add(fd: FormData) {
  "use server";
  const me = await getMe();
  const topic = String(fd.get("topic") ?? "").trim().slice(0, 200);
  if (!me || !topic || todayISO() > TOPICS_DUE) return;
  const notes = String(fd.get("notes") ?? "").trim().slice(0, 1000) || null;
  const sb = await supabaseServer();
  await sb.from("train_topics").insert({ staff_id: me.id, topic, notes });
  revalidatePath("/");
}

async function remove(fd: FormData) {
  "use server";
  const me = await getMe();
  if (!me) return;
  const sb = await supabaseServer();
  await sb.from("train_topics").delete().eq("id", String(fd.get("id")));
  revalidatePath("/");
}

type Row = { id: string; topic: string; notes: string | null; staff_id: string; staff: unknown };

/** Home card: submit Train the Team topics. Managers see everyone's ideas. */
export default async function TrainTopics({ meId, isManager }: { meId: string; isManager: boolean }) {
  const open = todayISO() <= TOPICS_DUE;
  if (!open && (!isManager || todayISO() > "2027-02-08")) return null; // managers keep the list until the training
  const sb = await supabaseServer();
  const { data } = await sb.from("train_topics").select("id, topic, notes, staff_id, staff:staff_id(first_name)").order("created_at");
  const rows = (data ?? []) as Row[];
  if (!open && !rows.length) return null;
  const mine = rows.filter((r) => r.staff_id === meId);
  const name = (r: Row) => (r.staff as { first_name: string } | null)?.first_name ?? "";
  return (
    <>
      <div className="label">Train the Team · Feb 8</div>
      <div className="card ann">
        {open ? (
          <>
            <b>What should we train on?</b>
            <p style={{ margin: "6px 0 0" }}>Send your topic ideas by <b>Wed, Dec 23</b>. Add as many as you like.</p>
            <form action={add}>
              <label htmlFor="tt">Topic</label>
              <input id="tt" name="topic" required maxLength={200} placeholder="e.g. Faster blowouts, consultation scripts" />
              <label htmlFor="tn">Anything else? (optional)</label>
              <textarea id="tn" name="notes" rows={2} maxLength={1000} />
              <button className="btn">Send topic</button>
            </form>
          </>
        ) : <p style={{ margin: 0 }}><b>Topic ideas closed Dec 23.</b> Only managers see this list now.</p>}
        {(isManager ? rows : mine).length > 0 && (
          <>
            <p className="label" style={{ marginBottom: 4 }}>{isManager ? `Everyone's ideas (${rows.length})` : "Your ideas"}</p>
            {(isManager ? rows : mine).map((r) => (
              <div className="item" key={r.id}>
                <span>{r.topic}{r.notes && <><br /><small className="note">{r.notes}</small></>}</span>
                <span className="m">{isManager && name(r)}<form action={remove}><input type="hidden" name="id" value={r.id} /><button className="linkbtn">Remove</button></form></span>
              </div>
            ))}
          </>
        )}
      </div>
    </>
  );
}
