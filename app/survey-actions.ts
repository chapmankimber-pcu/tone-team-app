"use server";
import { revalidatePath } from "next/cache";
import { getMe, supabaseAdmin } from "@/lib/supabase/server";
import { viewAsReturnId } from "@/lib/viewAs";
import { surveyDoneKey } from "@/lib/survey";

/** "I already finished it": stops the survey pop-up for this person on all their devices. */
export async function finishSurvey(): Promise<boolean> {
  const me = await getMe();
  if (!me) return false;
  // A manager looking around in "View as" must not switch off a teammate's reminder.
  const backId = await viewAsReturnId();
  if (backId && backId !== me.id) return true;
  const { error } = await supabaseAdmin().from("settings").upsert({ key: surveyDoneKey(me.id), value: new Date().toISOString() });
  if (error) return false;
  revalidatePath("/"); // the Home card shows it as finished
  return true;
}
