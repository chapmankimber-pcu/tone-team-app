import { supabaseAdmin, type Me } from "@/lib/supabase/server";
import { todayISO } from "@/lib/dates";
import { homeCardIsOn, SURVEY_DONE_PREFIX, SURVEY_LINKS, SURVEY_TITLE, surveyDoneKey, surveyFor } from "@/lib/survey";

const newTab = { target: "_blank", rel: "noopener noreferrer" };

/** Top of Home: the survey for this person's role. Managers get both links and who has marked it finished. */
export default async function SurveyCard({ me }: { me: Me }) {
  const today = todayISO();
  if (!homeCardIsOn(today)) return null;
  const db = supabaseAdmin();
  const survey = surveyFor(me.role, today);

  if (survey) {
    const { data: done } = await db.from("settings").select("key").eq("key", surveyDoneKey(me.id)).maybeSingle();
    return (
      <section className="card surveycard">
        <h2>{SURVEY_TITLE}</h2>
        {done ? <p>✓ You marked your survey finished. Thank you!</p> : <><p>{survey.body}</p><p><b>{survey.due}</b></p></>}
        <a className={done ? "more" : "btn"} href={survey.url} {...newTab}>{done ? "Open the survey again ›" : "Take my survey"}</a>
      </section>
    );
  }

  const [{ data: team, error: e1 }, { data: marks, error: e2 }] = await Promise.all([
    db.from("staff").select("id, first_name").eq("active", true).neq("role", "manager").neq("first_name", "Test").order("first_name"),
    db.from("settings").select("key").like("key", `${SURVEY_DONE_PREFIX}%`),
  ]);
  const finished = new Set((marks ?? []).map((m) => m.key.slice(SURVEY_DONE_PREFIX.length)));
  const names = (want: boolean) => (team ?? []).filter((p) => finished.has(p.id) === want).map((p) => p.first_name).join(", ");
  return (
    <section className="card surveycard">
      <h2>{SURVEY_TITLE}</h2>
      {e1 || e2 ? <p>Couldn&apos;t load who has finished. Try again in a minute.</p> : (
        <>
          <p><b>Marked finished:</b> {names(true) || "no one yet"}</p>
          <p><b>Not yet:</b> {names(false) || "everyone's done"}</p>
        </>
      )}
      <a className="more" href={SURVEY_LINKS.stylist} {...newTab}>Stylist survey ›</a>
      <a className="more" href={SURVEY_LINKS.support} {...newTab}>Front desk survey ›</a>
      <small className="note">Only you see this list. It counts who tapped &quot;I already finished it&quot;. Jotform has the actual answers.</small>
    </section>
  );
}
