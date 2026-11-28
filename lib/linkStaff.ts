import "server-only";
import { supabaseAdmin } from "@/lib/supabase/server";

/** Links a signed-in login to their row on the team list. False = not on the team. */
export async function linkStaff(userId: string, email: string): Promise<boolean> {
  const admin = supabaseAdmin();
  const { data: staff } = await admin.from("staff").select("id, auth_user_id").ilike("email", email).eq("active", true).maybeSingle();
  if (!staff) return false;
  if (!staff.auth_user_id) await admin.from("staff").update({ auth_user_id: userId }).eq("id", staff.id);
  return true;
}
