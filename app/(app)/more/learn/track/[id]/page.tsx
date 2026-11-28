import { notFound } from "next/navigation";
import Header from "@/components/Header";
import Back from "@/components/Back";
import { getMe, supabaseServer } from "@/lib/supabase/server";
import { referenceTracks, sections, KIND_LABEL, type Module } from "@/lib/learn";

/** Read-only look at a track: what's in it and where the lessons live. No progress shown. */
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const me = (await getMe())!;
  if (!referenceTracks(me).includes(id)) notFound();
  const sb = await supabaseServer();
  const [{ data: track }, { data: mods }, { data: mine }] = await Promise.all([
    sb.from("learn_tracks").select("name, blurb, notion_url").eq("id", id).maybeSingle(),
    sb.from("learn_modules").select("*").eq("track_id", id).eq("active", true).order("sort"),
    sb.from("learn_enrollments").select("id").eq("track_id", id).eq("staff_id", me.id).neq("status", "graduated").maybeSingle(),
  ]);
  if (!track) notFound();
  return (
    <>
      <Header title={track.name} sub={track.blurb ?? "Reference"} />
      <main>
        <Back href="/more/learn" label="Learn" />
        {mine && <a className="btn" href={`/more/learn/${mine.id}`}>Go to my training to submit test-outs</a>}
        {track.notion_url && (
          <a className="card ntn" href={track.notion_url} target="_blank" rel="noreferrer"><i>N</i><span>Open the {track.name} program in Notion</span></a>
        )}
        {sections((mods ?? []) as Module[]).map(([sec, list]) => (
          <section key={sec}>
            <div className="label">{sec}</div>
            <div className="card" style={{ padding: "4px 16px" }}>
              {list.map((m) => {
                const inner = (
                  <span className="tx"><b>{m.title}</b><small>{KIND_LABEL[m.kind]}{m.kind === "model" ? ` · ${m.models_required} model${m.models_required === 1 ? "" : "s"}` : ""}</small></span>
                );
                return m.notion_url
                  ? <a key={m.id} className="li" href={m.notion_url} target="_blank" rel="noreferrer">{inner}<span className="soft">›</span></a>
                  : <div key={m.id} className="li">{inner}</div>;
              })}
            </div>
          </section>
        ))}
        <p className="note">This is for reference. Your own progress shows under My training when you&apos;re on a track.</p>
      </main>
    </>
  );
}
