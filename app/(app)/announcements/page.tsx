import { revalidatePath } from "next/cache";
import Header from "@/components/Header";
import { getMe, supabaseServer } from "@/lib/supabase/server";
import { TZ } from "@/lib/dates";

async function post(fd: FormData) {
  "use server";
  const me = await getMe();
  const title = String(fd.get("title") ?? "").trim(), body = String(fd.get("body") ?? "").trim();
  if (me?.role !== "manager" || !title || !body) return;
  const sb = await supabaseServer();
  await sb.from("announcements").insert({ title, body, posted_by: me.id });
  revalidatePath("/announcements"); revalidatePath("/");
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
            </form>
          </details>
        )}
        {list && list.length ? list.map((a) => (
          <div className="card ann" key={a.id}>
            <div className="r"><span>📣 {(a.staff as unknown as { first_name: string } | null)?.first_name ?? "Tone"}</span><span>{day(a.posted_at)}</span></div>
            <b>{a.title}</b>
            <p style={{ margin: "6px 0 0", whiteSpace: "pre-wrap" }}>{a.body}</p>
            {isManager && <form action={remove}><input type="hidden" name="id" value={a.id} /><button className="linkbtn">Delete</button></form>}
          </div>
        )) : <p className="note">No announcements yet.</p>}
      </main>
    </>
  );
}
