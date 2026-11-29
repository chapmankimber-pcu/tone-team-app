import { NextResponse, type NextRequest } from "next/server";
import { backfillSalesMonth, runSync } from "@/lib/sync";
import { checkDrive } from "@/lib/google";

export const maxDuration = 300; // the Phorest export job can take a few minutes

/** Nightly: Vercel Cron calls this. `?days=N` re-pulls more history. */
export async function GET(req: NextRequest) {
  if (req.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const r = await runSync(Number(req.nextUrl.searchParams.get("days")) || 3);
  if (r.ok) await backfillSalesMonth().catch((e) => console.error("backfill", e)); // one older month per night until Jan 1
  await checkDrive().catch(() => {}); // Share my work: warn managers if Google ended the Drive connection
  return NextResponse.json(r, { status: r.ok ? 200 : 500 });
}
