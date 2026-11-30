import { NextResponse, type NextRequest } from "next/server";
import { previousMonth, runKpis } from "@/lib/kpis";
import { todayISO } from "@/lib/dates";

export const maxDuration = 300;

/** 1st of each month: last month's KPI scorecard from Phorest. `?month=YYYY-MM` redoes a month. */
export async function GET(req: NextRequest) {
  if (req.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const q = req.nextUrl.searchParams.get("month");
  const month = q && /^\d{4}-\d{2}$/.test(q) ? q : previousMonth(todayISO());
  const r = await runKpis(month);
  return NextResponse.json(r, { status: r.ok ? 200 : 500 });
}
