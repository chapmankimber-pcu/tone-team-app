import { supabaseAdmin, type Me } from "@/lib/supabase/server";
import { todayISO } from "@/lib/dates";
import { popupIsOn, surveyDoneKey, surveyFor } from "@/lib/survey";
import SurveyPopup from "@/components/SurveyPopup";

/** Decides whether this person still owes the survey. Shows nothing if that can't be checked. */
export default async function SurveyGate({ me }: { me: Me }) {
  const today = todayISO();
  const survey = surveyFor(me.role, today);
  if (!survey || !popupIsOn(today)) return null;
  const { data, error } = await supabaseAdmin().from("settings").select("key").eq("key", surveyDoneKey(me.id)).maybeSingle();
  if (error || data) return null;
  return <SurveyPopup body={survey.body} due={survey.due} staffId={me.id} />;
}
