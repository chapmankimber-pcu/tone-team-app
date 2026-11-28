import { redirect } from "next/navigation";
import Header from "@/components/Header";
import Back from "@/components/Back";
import { getMe, supabaseServer } from "@/lib/supabase/server";
import { stamp } from "@/lib/dates";
import { weekStart } from "@/lib/social";

export default async function Page() {
  const me = await getMe();
  if (me?.role !== "manager") redirect("/more/social");
  const sb = await supabaseServer();
  const since = new Date(Date.now() - 60 * 864e5).toISOString();
  const [{ data: shares }, { data: staff }] = await Promise.all([
    sb.from("social_shares").select("id, service, products, guest_tag, notes, drive_folder_url, file_count, status, created_at, staff_id, staff:staff_id(first_name, last_name), files:social_share_files(label)").gte("created_at", since).neq("status", "uploading").order("created_at", { ascending: false }),
    sb.from("staff").select("id, first_name, role").eq("active", true).in("role", ["stylist", "support", "manager"]).order("first_name"),
  ]);
  const wkStart = new Date(weekStart() + "T05:00:00Z").toISOString();
  const weekCount = (id: string) => (shares ?? []).filter((s) => s.staff_id === id && s.created_at >= wkStart).length;
  return (
    <>
      <Header title="Team shares" sub="Work shared for Tone's social media" />
      <main>
        <Back href="/more/social" label="Social" />
        <div className="label">This week</div>
        <div className="card chips-row">
          {(staff ?? []).map((s) => <span key={s.id} className={`tag ${weekCount(s.id) ? "ok" : ""}`}>{s.first_name} {weekCount(s.id)}</span>)}
        </div>
        <div className="label">Last 60 days</div>
        {(shares ?? []).length ? (shares ?? []).map((s) => {
          const who = s.staff as unknown as { first_name: string; last_name: string } | null;
          const labels = [...new Set(((s.files as unknown as { label: string }[]) ?? []).map((f) => f.label))];
          return (
            <div className="card share" key={s.id}>
              <div className="r"><b>{s.service}</b><span className="note" style={{ margin: 0 }}>{stamp(s.created_at)}</span></div>
              <small>{who ? `${who.first_name} ${who.last_name}` : "Someone"} · {s.file_count} file{s.file_count === 1 ? "" : "s"}{labels.length ? ` (${labels.join(", ")})` : ""}</small>
              {s.status === "partial" && <span className="tag hot">Some files didn&apos;t upload</span>}
              <dl>
                {s.products && <><dt>Products</dt><dd>{s.products}</dd></>}
                {s.guest_tag && <><dt>Guest tag</dt><dd>{s.guest_tag}</dd></>}
                {s.notes && <><dt>Notes</dt><dd>{s.notes}</dd></>}
                <dt>Consent</dt><dd>Guest said OK</dd>
              </dl>
              {s.drive_folder_url && <a className="minibtn dark" href={s.drive_folder_url} target="_blank" rel="noreferrer">Open in Google Drive</a>}
            </div>
          );
        }) : <p className="note">No shares yet.</p>}
        <p className="note">To see the photos, open the folder while signed in to Google as info@kimberchapman.com.</p>
      </main>
    </>
  );
}
