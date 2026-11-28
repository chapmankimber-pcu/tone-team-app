import { NextResponse, type NextRequest } from "next/server";
import { cookies } from "next/headers";
import { getMe } from "@/lib/supabase/server";
import { finishConnect, rootFolder, APP_URL } from "@/lib/google";

/** Google sends the manager back here after they say Allow. */
export async function GET(req: NextRequest) {
  const back = (msg: string) => NextResponse.redirect(`${APP_URL}/more/social/manage?drive=${encodeURIComponent(msg)}`);
  const me = await getMe();
  if (me?.role !== "manager") return back("Only managers can connect Drive.");
  const store = await cookies();
  const state = store.get("g_state")?.value;
  store.delete("g_state");
  const sp = req.nextUrl.searchParams;
  if (sp.get("error")) return back(`Google said: ${sp.get("error")}`);
  if (!state || state !== sp.get("state") || !sp.get("code")) return back("That sign-in link expired. Tap Connect again.");
  try {
    await finishConnect(sp.get("code")!);
    await rootFolder(); // makes "Tone Team Photos" right away so Kimber can see it
    return back("ok");
  } catch (e) {
    return back(e instanceof Error ? e.message : "Something went wrong");
  }
}
