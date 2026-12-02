import { revalidatePath } from "next/cache";
import Header from "@/components/Header";
import { getMe, supabaseServer } from "@/lib/supabase/server";
import { TZ } from "@/lib/dates";
import { notify } from "@/lib/push";

async function post(fd: FormData) {
  "use server";
  const me = await getMe();
  const title = String(fd.get("title") ?? "").trim(), body = String(fd.get("body") ?? "").trim();
  if (me?.role !== "manager" || !title || !body) return;
  const sb = await supabaseServer();
  await sb.from("announcements").insert({ title, body, posted_by: me.id });
  // Push to the whole team on every new announcement (Kimber 2026-12-01).
  await ping(title, body);
  revalidatePath("/announcements"); revalidatePath("/");
}

const ping = (title: string, body: string) =>
  notify({ roles: ["manager", "stylist", "support"] }, { title: `📣 ${title}`, body: body.length > 140 ? body.slice(0, 137) + "..." : body, url: "/announcements" });

/** Managers can re-send the push for an announcement (e.g. one added outside the app). */
async function resend(fd: FormData) {
  "use server";
  const me = await getMe();
  if (me?.role !== "manager") return;
  const sb = await supabaseServer();
  const { data: a } = await sb.from("announcements").select("title, body").eq("id", String(fd.get("id"))).single();
  if (a) await ping(a.title, a.body);
  revalidatePath("/announcements");
}

async function remove(fd: FormData) {
  "use server";
  const me = await getMe();
  if (me?.role !== "manager") return;
  const sb = await supabaseServer();
  await sb.from("announcements").delete().eq("id", String(fd.get("id")));
  revalidatePath("/announcements"); revalidatePath("/");
}

export default async function Page() {
  const me = (await getMe())!;
  const isManager = me.role === "manager";
  const sb = await supabaseServer();
  const { data: list } = await sb.from("announcements").select("id, title, body, posted_at, staff:posted_by(first_name)").order("posted_at", { ascending: false });
  const day = (t: string) => new Intl.DateTimeFormat("en-US", { timeZone: TZ, month: "short", day: "numeric", year: "numeric" }).format(new Date(t));
  return (
    <>
      <Header title="Announcements" sub="Newest first" />
      <main>
        <a href="/" className="note" style={{ display: "inline-block", marginBottom: 8 }}>‹ Home</a>
        {isManager && (
          <details className="card" style={{ marginBottom: 12 }}>
            <summary><b>+ Post an announcement</b></summary>
            <form action={post}>
              <label htmlFor="t">Title</label>
              <input id="t" name="title" required />
              <label htmlFor="b">Message</label>
              <textarea id="b" name="body" rows={4} required />
              <button className="btn">Post to everyone</button>
              <p className="note" style={{ margin: "6px 0 0" }}>Everyone with notifications turned on gets a ping.</p>
            </form>
          </details>
        )}
        {list && list.length ? list.map((a) => (
          <div className="card ann" key={a.id}>
            <div className="r"><span>📣 {(a.staff as unknown as { first_name: string } | null)?.first_name ?? "Tone"}</span><span>{day(a.posted_at)}</span></div>
            <b>{a.title}</b>
            <p style={{ margin: "6px 0 0", whiteSpace: "pre-wrap" }}>{a.body}</p>
            {isManager && (
              <div style={{ display: "flex", gap: 16 }}>
                <form action={resend}><input type="hidden" name="id" value={a.id} /><button className="linkbtn">Send notification</button></form>
                <form action={remove}><input type="hidden" name="id" value={a.id} /><button className="linkbtn">Delete</button></form>
              </div>
            )}
          </div>
        )) : <p className="note">No announcements yet.</p>}
      </main>
    </>
  );
}
