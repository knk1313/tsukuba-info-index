import type { Metadata } from "next";
import { EntityHeader, shadeClass } from "@/components";
import { cx } from "@/components/cx";
import {
  CALENDAR_PATH,
  CALENDAR_VIEWS,
  DAY_STEPS,
  calendarDays,
  calendarMonths,
  dayHref,
  dayId,
  longRuns,
  monthsLabel,
  viewCount,
  type CalendarDay,
  type CalendarEntry,
  type CalendarEvent,
  type CalendarMonth,
  type CalendarView,
} from "@/lib/calendar";
import { breadcrumbJsonLd, serializeJsonLd } from "@/lib/seo/jsonld";
import { regionMetadata } from "@/lib/seo/metadata";
import "./Calendar.css";

const HEADING = "つくば周辺のイベントカレンダー";
export const LONG_HEADING = "長期の展示など";
const WEEKDAYS = ["日", "月", "火", "水", "木", "金", "土"];
const BREADCRUMBS = [{ label: "ホーム", href: "/" }, { label: "イベント", href: "/events" }, { label: "カレンダー" }];

export function calendarMetadata(now: Date): Metadata {
  const months = monthsLabel(now);
  const description = `${months}につくば市、土浦市、守谷市など周辺の市町村で開かれるイベントの日程。日ごとの件数と開始時刻、無料の催し、子供向けの催し。`;
  return regionMetadata(CALENDAR_PATH, `${HEADING} ${months}`, description, true);
}

function dayName({ month, day, weekday, holiday }: CalendarDay): string {
  return `${month}月${day}日(${WEEKDAYS[weekday]}${holiday ? "・祝" : ""})`;
}

function dayTone({ weekday, holiday }: Pick<CalendarDay, "weekday" | "holiday">): string | false {
  if (weekday === 0 || holiday) return "is-off";
  return weekday === 6 && "is-saturday";
}

function Count({ day, view = "all", switched = false }: { day: CalendarDay; view?: CalendarView; switched?: boolean }) {
  const count = viewCount(day.entries, view);
  if (count === 0) return null;
  return (
    <a className={cx("app__cal-count", shadeClass(count, DAY_STEPS))} data-view={switched ? view : undefined} href={switched ? `#${dayId(day.date)}` : dayHref(day.date)} aria-label={`${dayName(day)} ${count}件`}>
      <span className="app__cal-figure">{count}</span>件
    </a>
  );
}

function MonthTable({ month }: { month: CalendarMonth }) {
  return (
    <div>
      <h2 id={month.id} className="app__cal-month">
        {month.label}
      </h2>
      <table className="app__cal-table" aria-labelledby={month.id}>
        <thead>
          <tr>
            {WEEKDAYS.map((name, weekday) => (
              <th key={name} scope="col" className={cx(dayTone({ weekday, holiday: null }))}>
                {name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {month.weeks.map((week, index) => (
            <tr key={index}>
              {week.map((day, weekday) =>
                day ? (
                  <td key={weekday} className={cx(dayTone(day), day.past && "is-past", day.today && "is-today")} aria-current={day.today ? "date" : undefined}>
                    <div className="app__cal-cell">
                      <span className="app__cal-date">
                        <span className="app__cal-number">{day.day}</span>
                        {day.holiday && <span className="app__cal-holiday">祝</span>}
                      </span>
                      {CALENDAR_VIEWS.map((view) => (
                        <Count key={view} day={day} view={view} switched />
                      ))}
                    </div>
                  </td>
                ) : (
                  <td key={weekday} />
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function DayStrip({ days }: { days: readonly CalendarDay[] }) {
  return (
    <ol className="app__cal-strip">
      {days.map((day, index) => (
        <li key={day.date} className={cx("app__cal-cell", dayTone(day), day.today && "is-today")} aria-current={day.today ? "date" : undefined}>
          <span className="app__cal-weekday">{day.holiday ? `${WEEKDAYS[day.weekday]}祝` : WEEKDAYS[day.weekday]}</span>
          <span className="app__cal-number">{index === 0 || day.day === 1 ? `${day.month}/${day.day}` : day.day}</span>
          <Count day={day} />
        </li>
      ))}
    </ol>
  );
}

const viewsOf = (entries: readonly CalendarEntry[]) => CALENDAR_VIEWS.filter((view) => viewCount(entries, view) > 0).join(" ");

function EntryList({ entries }: { entries: readonly CalendarEntry[] }) {
  return (
    <ul className="app__cal-list">
      {entries.map((entry) => (
        <li key={entry.id} data-kids={entry.kids || undefined} data-free={entry.free || undefined}>
          <a href={entry.href}>{entry.name}</a>
          <p>
            {entry.times.map((time) => (
              <span key={time} className="app__cal-time">
                {time}
              </span>
            ))}
            {entry.city && <span>{entry.city}</span>}
            {entry.free && <span className="app__cal-mark">無料</span>}
            {entry.rescheduled && <span className="app__cal-mark is-changed">日程変更</span>}
          </p>
        </li>
      ))}
    </ul>
  );
}

function EntrySection({ id, heading, off, entries }: { id: string; heading: string; off?: boolean; entries: readonly CalendarEntry[] }) {
  return (
    <section id={id} className="app__cal-section" data-views={viewsOf(entries)}>
      <div className="app__cal-head">
        <h2 className={cx(off && "is-off")}>{heading}</h2>
        <a href="#calendar">カレンダーへ</a>
      </div>
      <EntryList entries={entries} />
    </section>
  );
}

const FILTERS = [
  { value: "kids", label: "子供向け" },
  { value: "free", label: "無料" },
] as const;

export function CalendarContent({ events, now }: { events: readonly CalendarEvent[]; now: Date }) {
  const days = calendarDays(events, now);
  const long = longRuns(events, now);
  const all = [...days.flatMap((day) => day.entries), ...long];
  const filters = FILTERS.filter(({ value }) => viewCount(all, value) > 0);
  return (
    <div className="app__cal">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(breadcrumbJsonLd(BREADCRUMBS, CALENDAR_PATH)) }} />
      <EntityHeader breadcrumbs={BREADCRUMBS} title={HEADING} />
      {filters.length > 0 && (
        <div className="app__cal-filter" role="group" aria-label="絞り込み">
          {filters.map(({ value, label }) => (
            <label key={value}>
              <input type="checkbox" name="view" value={value} />
              {label}
            </label>
          ))}
        </div>
      )}
      <div className="app__cal-body">
        <div id="calendar" className="app__cal-months">
          {calendarMonths(days).map((month) => (
            <MonthTable key={month.id} month={month} />
          ))}
          {long.length > 0 && (
            <a className="app__cal-long" href="#long" data-views={viewsOf(long)}>
              {LONG_HEADING}
            </a>
          )}
        </div>
        <div className="app__cal-days">
          {CALENDAR_VIEWS.filter((view) => viewCount(all, view) === 0).map((view) => (
            <p key={view} className="app__empty" data-view={view}>
              {view === "all" ? "イベントはまだありません" : "条件に合うイベントはありません"}
            </p>
          ))}
          {days.map(
            (day) =>
              day.entries.length > 0 && (
                <EntrySection
                  key={day.date}
                  id={dayId(day.date)}
                  heading={day.holiday ? `${dayName(day)} ${day.holiday}` : dayName(day)}
                  off={dayTone(day) === "is-off"}
                  entries={day.entries}
                />
              ),
          )}
          {long.length > 0 && <EntrySection id="long" heading={LONG_HEADING} entries={long} />}
        </div>
      </div>
    </div>
  );
}
