"use server";
import { redirect } from "next/navigation";
import { getMe, supabaseServer } from "@/lib/supabase/server";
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
  if (!(await endViewAs())) {
    // Couldn't restore the manager, so don't leave them signed in as someone else.
    const sb = await supabaseServer();
    await sb.auth.signOut();
    redirect("/login");
  }
  redirect("/more");
}
