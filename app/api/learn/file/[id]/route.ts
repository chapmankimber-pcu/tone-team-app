import { getMe, supabaseServer } from "@/lib/supabase/server";
import { driveMedia } from "@/lib/google";

/**
 * Shows a test-out photo inside the app. Row level security decides who may see it
 * (the trainee, their mentor, managers); the file itself stays private in Kimber's Drive.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id) || !(await getMe())) return new Response("Not found", { status: 404 });
  const sb = await supabaseServer();
  const { data: f } = await sb.from("learn_submission_files").select("drive_file_id, mime").eq("id", id).maybeSingle();
  if (!f) return new Response("Not found", { status: 404 });
  try {
    const r = await driveMedia(f.drive_file_id);
    return new Response(r.body, {
      headers: { "content-type": f.mime || r.headers.get("content-type") || "application/octet-stream", "cache-control": "private, max-age=86400" },
    });
  } catch {
    return new Response("Couldn't load from Google Drive", { status: 502 });
  }
}
