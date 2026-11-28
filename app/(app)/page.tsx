import Header from "@/components/Header";
import { getMe, supabaseAdmin, supabaseServer } from "@/lib/supabase/server";
import { upcomingEvents, type CalEvent } from "@/lib/calendar";
import Icon from "@/components/Icon";
import { QUICK } from "@/lib/quickLinks";
import { daysUntil, greeting, longDate, todayISO, weekIndex, TZ } from "@/lib/dates";

export default async function Home() {
  const me = (await getMe())!;
  const sb = await supabaseServer();
  const today = todayISO();
  const [{ data: ev }, { data: ann }, { data: quotes }, { data: amen }] = await Promise.all([
    sb.from("events").select("title, starts_at, all_day").eq("show_countdown", true).gte("starts_at", today).order("starts_at").limit(1).maybeSingle(),
    sb.from("announcements").select("title, body, posted_at").order("posted_at", { ascending: false }).limit(1).maybeSingle(),
    sb.from("quotes").select("text, author").order("sort"),
    sb.from("amenities").select("section, item, options").order("section").order("sort"),
  ]);
  // Team Apple Calendar (view only). The private feed link lives in the settings table, not in code.
  let cal: CalEvent[] | null = null;
  try {
    const { data: setting } = await supabaseAdmin().from("settings").select("value").eq("key", "team_calendar_url").maybeSingle();
    if (setting?.value) cal = await upcomingEvents(setting.value, 5);
  } catch {
    cal = null;
  }
  const calWhen = (e: CalEvent) =>
    new Intl.DateTimeFormat("en-US", e.allDay
      ? { timeZone: "UTC", weekday: "short", month: "short", day: "numeric" }
      : { timeZone: TZ, weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(e.start);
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
        <div className="label">Latest announcement</div>
        <div className="card ann">
          {ann ? (
            <>
              <div className="r"><span>📣 Kimber</span><span>{new Intl.DateTimeFormat("en-US", { timeZone: TZ, month: "short", day: "numeric" }).format(new Date(ann.posted_at))}</span></div>
              <b>{ann.title}</b>
              <p style={{ margin: "6px 0 0" }}>{ann.body}</p>
            </>
          ) : <p style={{ margin: 0 }}>No announcements yet.</p>}
          <a className="more" href="/announcements">See all announcements ›</a>
        </div>
        <a className="slack" href="https://tonesalon.slack.com" target="_blank" rel="noreferrer">
          <span aria-hidden="true">💬</span><span><b>Open Slack</b><small>Team chat, the front desk and trainers</small></span><span aria-hidden="true">›</span>
        </a>
        <div className="label">Quick links</div>
        <div className="q">
          {QUICK.map((x) => <a key={x.slug} href={`/more/${x.slug}`}><Icon name={x.icon} />{x.label}</a>)}
        </div>
        {cal && (
          <>
            <div className="label">Coming up</div>
            <div className="card">
              {cal.length ? cal.map((e, i) => (
                <div className="item" key={i}>
                  <span>{e.title}</span>
                  <span className="m">{calWhen(e)}</span>
                </div>
              )) : <p style={{ margin: 0 }}>Nothing on the team calendar yet.</p>}
            </div>
          </>
        )}
        {amen && amen.length > 0 && (
          <>
            <div className="label">Amenities menu</div>
            <div className="card">
              <p className="note" style={{ margin: "0 0 4px" }}>All complimentary. Offer every guest a drink and a snack.</p>
              {(["Drinks", "Snacks"] as const).map((sec) => (
                <div key={sec}>
                  <div className="amen-h">{sec}</div>
                  {amen.filter((a) => a.section === sec).map((a) => (
                    <div className="item" key={a.item}>
                      <span>{a.item}</span>
                      {a.options && <span className="m">{a.options}</span>}
                    </div>
                  ))}
                </div>
              ))}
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
        
      </main>
    </>
  );
}
