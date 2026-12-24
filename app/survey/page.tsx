import { redirect } from "next/navigation";
import SurveyRoom from "@/components/SurveyRoom";
import { getMe } from "@/lib/supabase/server";
import { todayISO } from "@/lib/dates";
import { surveyFor } from "@/lib/survey";

export const metadata = { title: "My survey" };

/** Outside the (app) group on purpose: the tab bar would let one tap throw away unfinished answers. */
export default async function Page() {
  const me = await getMe();
  if (!me) redirect("/login");
  const survey = surveyFor(me.role, todayISO());
  if (!survey) redirect("/");
  return <SurveyRoom url={survey.url} />;
}
