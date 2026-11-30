"use server";
import { redirect } from "next/navigation";
import { getMe } from "@/lib/supabase/server";
import { endViewAs, startViewAs, viewAsReturnId } from "@/lib/viewAs";

export async function viewAs(fd: FormData) {
  const me = await getMe();
  const target = String(fd.get("staff_id") ?? "");
  // Only a real manager, not already viewing as someone, can start.
  if (me?.role !== "manager" || (await viewAsReturnId()) || !/^[0-9a-f-]{36}$/.test(target) || target === me.id) redirect("/more");
  if (!(await startViewAs(me.id, target))) redirect("/more?viewas=failed");
  redirect("/");
}

export async function backToMe() {
  const r = await endViewAs();
  // Never sign anyone out here (a double tap used to do that and the login email limit then locked
  // Kimber out, 2026-11-30). If switching back fails, stay put and show a message with a retry.
  redirect(r === "failed" ? "/more?viewas=backfailed" : "/more");
}
