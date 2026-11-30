import { Fragment } from "react";
import { SECTIONS, misses, show, type KpiRow } from "@/lib/kpiView";

const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const monthName = (m: string) => `${MON[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}`;

/** One stylist's monthly KPIs: last month vs targets, then a month-by-month grid like Tone's sheet. */
export default function Scorecard({ rows, style }: { rows: KpiRow[]; style?: string }) {
  if (!rows.length) return <div className="card"><p style={{ margin: 0 }}>Your monthly scorecard fills in on the 1st of each month from Phorest.</p></div>;
  const sorted = [...rows].sort((a, b) => a.month.localeCompare(b.month));
  const last = sorted[sorted.length - 1];
  const year = last.month.slice(0, 4);
  const cols = sorted.filter((r) => r.month.startsWith(year));
  const miss = misses(last);
  const targeted = SECTIONS.flatMap((s) => s.rows).filter((d) => d.target);
  return (
    <>
      <div className="card">
        <p className="label" style={{ marginTop: 0 }}>{monthName(last.month)} vs targets</p>
        {targeted.map((d) => {
          const v = d.value(last), t = d.target!(last);
          return (
            <div className="item" key={d.key}>
              <span>{d.label}</span>
              <span className="m">
                <b>{show(d.fmt, v)}</b>{" "}
                {t === null ? <span className="tag">no target (70%+ booked)</span>
                  : v === null ? <span className="tag">not available</span>
                  : v >= t ? <span className="tag ok">hit {show(d.fmt, t)}</span>
                  : <span className="tag hot">goal {show(d.fmt, t)}</span>}
              </span>
            </div>
          );
        })}
        {style !== "Just the numbers" && (miss.length ? (
          <p style={{ margin: "10px 0 0" }}><b>Focus this month: {miss[0].d.label.toLowerCase()}.</b> {miss[0].d.tip}</p>
        ) : <p style={{ margin: "10px 0 0" }}><b>Every target hit last month.{style === "Push me" ? " Time to raise the bar." : " Amazing work!"}</b></p>)}
      </div>
      <div className="kpi-wrap card">
        <table className="kpi">
          <thead><tr><th>{year}</th>{cols.map((r) => <th key={r.month}>{MON[Number(r.month.slice(5, 7)) - 1]}</th>)}</tr></thead>
          <tbody>
            {SECTIONS.map((s) => (
              <Fragment key={s.title}>
                <tr className="sec"><th colSpan={cols.length + 1}>{s.title}</th></tr>
                {s.rows.map((d) => (
                  <tr key={d.key}>
                    <th>{d.label}</th>
                    {cols.map((r) => {
                      const v = d.value(r), t = d.target?.(r) ?? null;
                      return <td key={r.month} className={v !== null && t !== null ? (v >= t ? "ok" : "hot") : undefined}>{show(d.fmt, v)}</td>;
                    })}
                  </tr>
                ))}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
      <p className="note">From Phorest on the 1st of each month. These are Tone&apos;s own counts and can differ a little from Phorest&apos;s Staff Performance report. Utilization = booked hours ÷ hours scheduled in Phorest. Prebook = left with the next visit booked with the same stylist. Social is tracked on the Social media page.</p>
    </>
  );
}
