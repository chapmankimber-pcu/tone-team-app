import { getMe } from "@/lib/supabase/server";
import { handbookPdf } from "@/lib/handbook";

// The handbook PDF is for the team only, so it is served behind sign-in (not from /public).
export async function GET() {
  if (!(await getMe())) return new Response("Sign in to the Tone app to read the handbook.", { status: 401 });
  return new Response(new Uint8Array(handbookPdf()), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": 'inline; filename="Tone-Salon-Employee-Handbook.pdf"',
      "Cache-Control": "private, max-age=3600",
    },
  });
}
