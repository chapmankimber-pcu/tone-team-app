import Header from "@/components/Header";
import { DRINKS, DRINK_RECIPES_SUB, DRINK_RECIPES_TITLE, ICED_STEPS } from "@/lib/drinks";
import { getMe, supabaseAdmin, supabaseServer } from "@/lib/supabase/server";
import { upcomingEvents, type CalEvent } from "@/lib/calendar";
import Icon from "@/components/Icon";
import SlackLink from "@/components/SlackLink";
import SurveyCard from "@/components/SurveyCard";
import WrappedCard from "@/components/WrappedCard";
import TrainTopics, { TOPICS_DUE } from "@/components/TrainTopics";
import WeekTodos from "@/components/WeekTodos";
import { QUICK } from "@/lib/quickLinks";
import { daysUntil, greeting, longDate, todayISO, weekIndex, TZ } from "@/lib/dates";

export default async function Home() {
  const sb = await supabaseServer();
  const today = todayISO();
  // Team Apple Calendar (view only). The private feed link lives in the settings table, not in code.
  // Everything below runs at the same time instead of one after another.
  const calP = (async (): Promise<CalEvent[] | null> => {
    try {
      const { data: setting } = await supabaseAdmin().from("settings").select("value").eq("key", "team_calendar_url").maybeSingle();
      return setting?.value ? await upcomingEvents(setting.value, 5) : null;
    } catch {
      return null;
    }
  })();
  // Newest required huddle this person hasn't marked watched (Kimber 2026-11-30: new huddles are required).
  const hudP = (async () => {
    const who = await getMe();
    if (!who) return null;
    const [{ data: hs }, { data: vs }] = await Promise.all([
      sb.from("huddles").select("id, title, huddle_date").eq("required", true).order("huddle_date", { ascending: false }).limit(20),
      sb.from("huddle_views").select("huddle_id").eq("staff_id", who.id),
    ]);
    const done = new Set((vs ?? []).map((v) => v.huddle_id));
    const todo = (hs ?? []).filter((h) => !done.has(h.id));
    return todo.length ? { next: todo[0], more: todo.length - 1 } : null;
  })();
  const [me0, cal, { data: ev }, { data: ann }, { data: quotes }, { data: amen }, hud] = await Promise.all([
    getMe(),
    calP,
    sb.from("events").select("title, starts_at, all_day").eq("show_countdown", true).gte("starts_at", today).order("starts_at").limit(1).maybeSingle(),
    sb.from("announcements").select("title, body, posted_at").order("posted_at", { ascending: false }).limit(1).maybeSingle(),
    sb.from("quotes").select("text, author").order("sort"),
    sb.from("amenities").select("section, item, options").order("section").order("sort"),
    hudP,
  ]);
  const me = me0!;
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
        <SurveyCard me={me} />
        <WrappedCard me={me} />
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
        <WeekTodos meId={me.id} isManager={me.role === "manager"} extra={today <= TOPICS_DUE || (me.role === "manager" && today <= "2027-02-08") ? <TrainTopics meId={me.id} isManager={me.role === "manager"} /> : null} />
        {hud && (
          <>
            <div className="label">Huddle to watch</div>
            <a className="card hud" href={`/more/huddles/${hud.next.id}`}>
              <span className="pl" aria-hidden="true">▶︎</span>
              <span>
                <b>{hud.next.title}</b><br />
                <small className="note">Tap to watch, then mark it watched{hud.more > 0 ? ` · ${hud.more} more waiting` : ""}</small>
              </span>
            </a>
          </>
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
        <SlackLink />
        <div className="label">Quick links</div>
        <div className="q">
          <a href="/announcements"><Icon name="megaphone" />Announcements</a>
          {QUICK.filter((x) => "home" in x).map((x) => <a key={x.slug} href={`/more/${x.slug}`}><Icon name={x.icon} />{x.label}</a>)}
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
              <div className="amen-h">{DRINK_RECIPES_TITLE}</div>
              <p className="note" style={{ margin: "2px 0 4px" }}>{DRINK_RECIPES_SUB} · tap a drink</p>
              {DRINKS.map((d) => (
                <details className="recipe" key={d.name}>
                  <summary><span>{d.name}</span><span className="m">{d.iced ? "Hot or iced" : "Hot"}</span></summary>
                  <ol>{d.steps.map((st) => <li key={st}>{st}</li>)}</ol>
                  {d.note && <p className="recipe-note">⚠️ {d.note}</p>}
                </details>
              ))}
              <details className="recipe">
                <summary><span>Making it iced</span></summary>
                <ol>{ICED_STEPS.map((st) => <li key={st}>{st}</li>)}</ol>
              </details>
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
