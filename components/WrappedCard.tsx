import type { Me } from "@/lib/supabase/server";
import type { ReactNode } from "react";
import { wrappedFor, YEAR, type Slide } from "@/lib/wrapped";

/** Home: "Your year, wrapped". A row of cards you swipe through. If it can't load, Home just goes without it. */
export default async function WrappedCard({ me }: { me: Me }) {
  const w = await wrappedFor(me).catch(() => null);
  if (!w) return null;
  const title = <div className="label" id="wrapped-title">Your year, wrapped</div>;

  if (w.kind === "waiting") {
    return (
      <>
        {title}
        <div className="card">
          <p style={{ margin: 0 }}>{w.months} {w.months === 1 ? "month" : "months"} of {YEAR} still {w.months === 1 ? "needs" : "need"} to be loaded from Phorest. Only you see this.</p>
          <a className="btn wr-btn" href="/goals#wrap-up">Load {YEAR}</a>
        </div>
      </>
    );
  }
  if (w.kind === "locked") {
    return (
      <>
        {title}
        <div className="wr-slide wr-solo">
          <span className="k">{YEAR}</span>
          <b>Almost there</b>
          <p>Your {YEAR} isn&apos;t over yet. Your wrapped opens here after your last day.</p>
        </div>
      </>
    );
  }
  const total = w.slides.length + 1;
  return (
    <section aria-labelledby="wrapped-title">
      {w.slides.length > 0 && (
        <>
          {title}
          <Row slides={w.slides} total={total} label={`Your ${YEAR}`}>
            <article className="wr-slide wr-end">
              <span className="k">That&apos;s a wrap</span>
              <b>Thank you, {me.first_name}</b>
              <p>Rest up. In 2027, we bloom.</p>
              {me.role !== "support" && <a href="/goals">See my final goals ›</a>}
              <span className="wr-n">{total} of {total}</span>
            </article>
          </Row>
        </>
      )}
      {w.salon && w.salon.slides.length > 0 && (
        <>
          <div className="label" id={w.slides.length ? undefined : "wrapped-title"}>The salon&apos;s year, wrapped</div>
          <Row slides={w.salon.slides} total={w.salon.slides.length} label={`The salon's ${YEAR}`} />
          <details className="card wr-team">
            <summary><b>Each stylist&apos;s year</b></summary>
            {w.salon.people.map((p) => (
              <details key={p.id}>
                <summary><span>{p.name}{p.open && <span className="tag low">still working</span>}</span><b>{p.total}</b></summary>
                <dl>{p.facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
              </details>
            ))}
          </details>
        </>
      )}
      <p className="note wr-note">
        Tone&apos;s own count from Phorest through {w.through}.{me.role !== "support" && " Sales are before tax."}
        {w.salon && " Only managers see the salon's year."}
        {w.salon && !w.live && <> <b>The team can&apos;t see theirs until you <a href="/goals#wrap-up">share it</a>.</b></>}
      </p>
    </section>
  );
}

/** One row of cards to swipe through. */
function Row({ slides, total, label, children }: { slides: Slide[]; total: number; label: string; children?: ReactNode }) {
  return (
    <div className="wr" tabIndex={0} role="group" aria-label={`${label}, ${total} cards. Swipe or scroll sideways.`}>
      {slides.map((s, i) => (
        <article className="wr-slide" key={s.k}>
          <span className="k">{s.k}</span>
          <b>{s.big}</b>
          <p>{s.line}</p>
          {s.sub && <small>{s.sub}</small>}
          <span className="wr-n">{i + 1} of {total}</span>
        </article>
      ))}
      {children}
    </div>
  );
}
