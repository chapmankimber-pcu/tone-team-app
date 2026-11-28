import Header from "@/components/Header";
import { getMe, supabaseServer } from "@/lib/supabase/server";

const NEEDED = 60; // % retention needed for a price increase (Kimber 2026-11-27)
const pct = (r: { guests: number; returned: number }) => (r.guests ? Math.round((r.returned / r.guests) * 100) : 0);
const short = (d: string) => new Date(d + "T12:00:00Z").toLocaleDateString("en-US", { timeZone: "UTC", month: "short", day: "numeric" });

function Meter({ label, r }: { label: string; r: { guests: number; returned: number } }) {
  const p = pct(r);
  return (
    <div className="meter">
      <div className="row"><span>{label}</span><b>{p}%</b></div>
      <div className={`bar ${p >= NEEDED ? "g" : ""}`}>
        <i style={{ width: `${Math.min(100, p)}%` }} />
        <span className="mark" style={{ left: `${NEEDED}%` }} aria-hidden="true" />
      </div>
      <small className="note" style={{ margin: "4px 0 0", display: "block" }}>{r.returned} of {r.guests} guests came back</small>
    </div>
  );
}

export default async function Page() {
  const me = (await getMe())!;
  const sb = await supabaseServer();
  const { data: latest } = await sb.from("stylist_retention").select("as_of").order("as_of", { ascending: false }).limit(1).maybeSingle();
  const { data: rows } = latest
    ? await sb.from("stylist_retention").select("staff_id, guests, returned, window_start, window_end").eq("as_of", latest.as_of)
    : { data: [] as { staff_id: string; guests: number; returned: number; window_start: string; window_end: string }[] };
  const { data: team } = await sb.from("staff").select("id, first_name");
  const name = new Map((team ?? []).map((s) => [s.id as string, s.first_name as string]));
  const win = rows?.[0] ? `Guests first seen ${short(rows[0].window_start)} – ${short(rows[0].window_end)}` : "";
  const mine = rows?.find((r) => r.staff_id === me.id);
  const isManager = me.role === "manager";

  const explain = (
    <p className="note">
      Retention = guests who came back to the same stylist within 90 days of their visit. {NEEDED}% or more is needed for a price increase.
      Counted by the app from Phorest appointments each night.
    </p>
  );

  return (
    <>
      <Header title={isManager ? "Goals" : "My goals"} sub="Guest retention" />
      <main>
        {isManager ? (
          <>
            <div className="label">Retention by stylist</div>
            <div className="card">
              {rows && rows.length ? (
                [...rows].sort((a, b) => pct(b) - pct(a)).map((r) => <Meter key={r.staff_id} label={name.get(r.staff_id) ?? "Stylist"} r={r} />)
              ) : (
                <p style={{ margin: 0 }}>Retention appears after tonight&apos;s sync.</p>
              )}
              {win && <p className="note" style={{ margin: "6px 0 0" }}>{win}</p>}
            </div>
            {explain}
          </>
        ) : me.role === "stylist" ? (
          <>
            <div className="label">Your guest retention</div>
            <div className="card">
              {mine ? (
                <>
                  <div className="big-num">{pct(mine)}%</div>
                  <p style={{ margin: "6px 0 0" }}>
                    {pct(mine) >= NEEDED ? "You're at or above 60%. That qualifies you for a price increase." : `${NEEDED - pct(mine)} points to go to reach ${NEEDED}% for a price increase.`}
                  </p>
                  <Meter label="Came back within 90 days" r={mine} />
                  {win && <p className="note" style={{ margin: "6px 0 0" }}>{win}</p>}
                </>
              ) : (
                <p style={{ margin: 0 }}>Your retention appears after tonight&apos;s sync.</p>
              )}
            </div>
            {explain}
          </>
        ) : (
          <p className="note">Team goals for support are coming next.</p>
        )}
        <p className="note">Service, retail and custom goals are next on this page.</p>
      </main>
    </>
  );
}
