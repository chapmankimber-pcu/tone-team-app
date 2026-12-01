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
  // Each person teaches ONE topic (Kimber 2026-11-30), so a new submission replaces theirs.
  await sb.from("train_topics").delete().eq("staff_id", me.id);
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
  const my = mine[mine.length - 1];
  // One row inside "This week's to-dos". Everyone teaches their own topic; the signed-in name goes with it.
  return (
    <div className={`li ${my ? "off" : ""}`} style={{ alignItems: "flex-start" }}>
      <span className="minibtn" style={{ margin: 0, display: "inline-block" }} aria-hidden="true">{my ? "✓" : "○"}</span>
      <span className="tx" style={{ flex: 1 }}>
        <b>Choose the topic you&apos;ll teach at Train the Team (Feb 8)</b>
        <small>{my ? `You're teaching: ${my.topic}` : open ? "Due Wed, Dec 23. Your name is attached automatically." : "Closed Dec 23."}</small>
        <details style={{ marginTop: 4 }}>
          <summary className="note" style={{ margin: 0 }}>{open ? (my ? "Change my topic" : "Submit my topic") : "See topics"}{isManager ? ` · ${rows.length} submitted` : ""}</summary>
          {open && (
            <form action={add}>
              <input name="topic" required maxLength={200} defaultValue={my?.topic ?? ""} placeholder="What you'll teach, e.g. Faster blowouts" aria-label="Your topic" />
              <textarea name="notes" rows={2} maxLength={1000} defaultValue={my?.notes ?? ""} placeholder="What you'll cover (optional)" aria-label="What you'll cover" style={{ marginTop: 6 }} />
              <button className="minibtn dark">{my ? "Save my topic" : "Submit my topic"}</button>
            </form>
          )}
          {isManager && rows.map((r) => (
            <div className="item" key={r.id}>
              <span><b>{name(r)}</b>: {r.topic}{r.notes && <><br /><small className="note">{r.notes}</small></>}</span>
              <span className="m"><form action={remove}><input type="hidden" name="id" value={r.id} /><button className="linkbtn">Remove</button></form></span>
            </div>
          ))}
        </details>
      </span>
    </div>
  );
}
