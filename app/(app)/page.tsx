import Header from "@/components/Header";
import { getMe, supabaseServer } from "@/lib/supabase/server";
import { daysUntil, greeting, longDate, todayISO, weekIndex, TZ } from "@/lib/dates";

export default async function Home() {
  const me = (await getMe())!;
  const sb = await supabaseServer();
  const today = todayISO();
  const [{ data: ev }, { data: ann }, { data: quotes }] = await Promise.all([
    sb.from("events").select("title, starts_at, all_day").eq("show_countdown", true).gte("starts_at", today).order("starts_at").limit(1).maybeSingle(),
    sb.from("announcements").select("title, body, posted_at").order("posted_at", { ascending: false }).limit(1).maybeSingle(),
    sb.from("quotes").select("text, author").order("sort"),
  ]);
  const quote = quotes?.length ? quotes[weekIndex() % quotes.length] : null;
  const evDay = ev ? new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date(ev.starts_at)) : null;

  return (
    <>
      <Header title={`${greeting()}, ${me.first_name}`} sub={longDate()} />
      <main>
        {ev && evDay && (
          <div className="count">
            <div>
              <div className="k">NEXT UP</div>
              <div className="t">{ev.title}</div>
              <small>{new Intl.DateTimeFormat("en-US", { timeZone: TZ, weekday: "short", month: "short", day: "numeric", year: "numeric" }).format(new Date(ev.starts_at))}</small>
            </div>
            <div className="cdn"><b>{daysUntil(evDay)}</b><span>days</span></div>
          </div>
        )}
        {ann && (
          <>
            <div className="label">Latest announcement</div>
            <div className="card ann">
              <b>{ann.title}</b>
              <p style={{ margin: "6px 0 0" }}>{ann.body}</p>
            </div>
          </>
        )}
        {quote && (
          <div className="bloom">
            <span className="w">Bloom</span><span className="k">2027 word of the year</span>
            <p className="qt">“{quote.text}”{quote.author ? ` · ${quote.author}` : ""}</p>
            <small className="note" style={{ margin: 0 }}>Quote of the week · new every Monday</small>
          </div>
        )}
        <p className="note">Step 1 of the build: sign-in and Home. Quick links, goals and the rest arrive page by page.</p>
      </main>
    </>
  );
}
