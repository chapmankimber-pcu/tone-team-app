import { notFound } from "next/navigation";
import Header from "@/components/Header";
import Back from "@/components/Back";
import LearnSubmitForm from "@/components/LearnSubmitForm";
import { getMe, supabaseServer } from "@/lib/supabase/server";
import { driveStatus } from "@/lib/google";
import { moduleState, type Module, type Sub } from "@/lib/learn";

export const maxDuration = 60; // making Drive folders + upload addresses

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const { e, m } = await searchParams;
  if (!e || !m) notFound();
  const me = (await getMe())!;
  const sb = await supabaseServer();
  const [{ data: enr }, { data: mod }, { data: subs }, drive] = await Promise.all([
    sb.from("learn_enrollments").select("id, staff_id, track_id").eq("id", e).maybeSingle(),
    sb.from("learn_modules").select("*").eq("id", m).maybeSingle(),
    sb.from("learn_submissions").select("*").eq("enrollment_id", e).eq("module_id", m),
    driveStatus(),
  ]);
  if (!enr || enr.staff_id !== me.id || !mod || mod.track_id !== enr.track_id) notFound();
  const st = moduleState(mod as Module, (subs ?? []) as Sub[]);
  const which = mod.kind === "model" ? `Model ${Math.min(st.passed + st.pending + 1, st.needed)} of ${st.needed}` : "Goes to Kimber for review";
  return (
    <>
      <Header title={mod.title} sub={which} />
      <main>
        <Back href={`/more/learn/${e}`} label="My training" />
        {drive.connected ? (
          <LearnSubmitForm enrollmentId={e} moduleId={m} kind={mod.kind} submitWhat={mod.submit_what} checklist={mod.checklist ?? []} />
        ) : (
          <div className="card"><p style={{ margin: 0 }}>Uploads aren&apos;t set up yet. Kimber has been asked to connect Google Drive.</p></div>
        )}
      </main>
    </>
  );
}
