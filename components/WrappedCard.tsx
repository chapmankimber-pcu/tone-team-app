import type { Me } from "@/lib/supabase/server";
import { wrappedFor, YEAR } from "@/lib/wrapped";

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
      {title}
      <div className="wr" tabIndex={0} role="group" aria-label={`Your ${YEAR}, ${total} cards. Swipe or scroll sideways.`}>
        {w.slides.map((s, i) => (
          <article className="wr-slide" key={s.k}>
            <span className="k">{s.k}</span>
            <b>{s.big}</b>
            <p>{s.line}</p>
            {s.sub && <small>{s.sub}</small>}
            <span className="wr-n">{i + 1} of {total}</span>
          </article>
        ))}
        <article className="wr-slide wr-end">
          <span className="k">That&apos;s a wrap</span>
          <b>Thank you, {me.first_name}</b>
          <p>Rest up. In 2027, we bloom.</p>
          {me.role !== "support" && <a href="/goals">See my final goals ›</a>}
          <span className="wr-n">{total} of {total}</span>
        </article>
      </div>
      <p className="note wr-note">
        Tone&apos;s own count from Phorest through {w.through}.{me.role !== "support" && " Sales are before tax."}
        {me.role === "manager" && !w.live && <> <b>Only you see this until you <a href="/goals#wrap-up">share it with the team</a>.</b></>}
      </p>
    </section>
  );
}
