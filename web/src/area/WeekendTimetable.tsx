import type { CSSProperties } from "react";
import { cx } from "../components/cx";
import { StatusBadge } from "../components/StatusBadge";
import { dayHref, type CalendarDay, type CalendarEntry } from "./calendarDays";
import "./WeekendTimetable.css";

export interface TimeAxis {
  from: number;
  to: number;
}

export interface TimeMark {
  left: number;
  width: number | null;
  early: boolean;
  late: boolean;
}

export interface TimedRow extends CalendarEntry {
  marks: TimeMark[];
}

export interface WeekendDay extends Omit<CalendarDay, "entries"> {
  timed: TimedRow[];
  others: CalendarEntry[];
  more: number;
  longRun: boolean;
}

export interface Weekend {
  days: WeekendDay[];
  opened: string;
  axis: TimeAxis;
  total: number;
  kids: number;
}

export interface WeekendTimetableProps {
  weekend: Pick<Weekend, "days" | "opened" | "axis">;
  longHeading: string;
  longHref: string;
}

const WEEKDAYS = ["日", "月", "火", "水", "木", "金", "土"];
const HOURS_PER_TICK = 3;

type Named = Pick<WeekendDay, "month" | "day" | "weekday" | "holiday">;

const dayName = ({ month, day, weekday, holiday }: Named) => `${month}月${day}日(${WEEKDAYS[weekday]}${holiday ? "・祝" : ""})`;
const percent = (share: number) => `${Number(share.toFixed(2))}%`;
const place = (hour: number, { from, to }: TimeAxis) => percent(((hour - from) / (to - from)) * 100);

function Switch({ days, opened }: { days: readonly WeekendDay[]; opened: string }) {
  return (
    <div className="app__week-switch" role="radiogroup" aria-label="日にち">
      {days.map(({ date, month, day, weekday, holiday }, index) => (
        <label key={date}>
          <input type="radio" name="weekend-day" value={index} defaultChecked={date === opened} />
          {month}/{day} {WEEKDAYS[weekday]}
          {holiday && "祝"}
        </label>
      ))}
    </div>
  );
}

function Hours({ axis }: { axis: TimeAxis }) {
  const hours = Array.from({ length: axis.to - axis.from + 1 }, (_, i) => axis.from + i).filter((hour) => hour % HOURS_PER_TICK === 0);
  return (
    <div className="app__week-hours" aria-hidden="true">
      {hours.map((hour) => (
        <span key={hour} style={{ left: place(hour, axis) }}>
          {hour}時
        </span>
      ))}
    </div>
  );
}

function Mark({ mark: { left, width, early, late } }: { mark: TimeMark }) {
  const edges = cx(early && "is-early", late && "is-late");
  if (width === null) return <span className={cx("app__week-open", edges)} style={{ "--left": percent(left) } as CSSProperties} />;
  return <span className={cx("app__week-bar", edges)} style={{ left: percent(left), width: percent(width) }} />;
}

function Row({ row, axis }: { row: TimedRow; axis: TimeAxis }) {
  return (
    <li>
      <a href={row.href}>{row.name}</a>
      <p>
        {row.times.length === 0 && <span className="app__week-sr">時刻の記載なし</span>}
        {row.times.map((time) => (
          <span key={time} className="app__week-time">
            {time}
          </span>
        ))}
        {row.city && <span>{row.city}</span>}
        {row.kids && <span className="app__week-word">子供向け</span>}
        {row.free && <span className="app__week-word">無料</span>}
        {row.rescheduled && <StatusBadge label="日程変更" tone="warning" />}
      </p>
      <div className={cx("app__week-track", row.marks.length === 0 && "is-timeless")} aria-hidden="true">
        <i className="app__week-noon" style={{ left: place(12, axis) }} />
        {row.marks.map((mark, index) => (
          <Mark key={index} mark={mark} />
        ))}
      </div>
    </li>
  );
}

function Day({ day, index, axis, headed, longHeading, longHref }: { day: WeekendDay; index: number; axis: TimeAxis; headed: boolean; longHeading: string; longHref: string }) {
  const { timed, others, more, longRun, today } = day;
  const rows: TimedRow[] = [...timed, ...others.map((row) => ({ ...row, marks: [] }))];
  return (
    <section className="app__week-day" data-day={index} aria-label={dayName(day)}>
      {headed && <h3>{dayName(day)}</h3>}
      {rows.length === 0 && (
        <p className="app__week-none">{longRun ? <a href={longHref}>{longHeading}</a> : today ? "このあとのイベントはありません" : "まだありません"}</p>
      )}
      {rows.length > 0 && (
        <>
          <Hours axis={axis} />
          <ul className="app__week-list">
            {rows.map((row) => (
              <Row key={row.id} row={row} axis={axis} />
            ))}
          </ul>
        </>
      )}
      {more > 0 && (
        <a className="app__week-more" href={dayHref(day.date)} aria-label={`${dayName(day)}のほか${more}件`}>
          ほか{more}件
        </a>
      )}
    </section>
  );
}

export function WeekendTimetable({ weekend: { days, opened, axis }, longHeading, longHref }: WeekendTimetableProps) {
  return (
    <div className="app__week">
      {days.length > 1 && <Switch days={days} opened={opened} />}
      <div className="app__week-days">
        {days.map((day, index) => (
          <Day key={day.date} day={day} index={index} axis={axis} headed={days.length > 1} longHeading={longHeading} longHref={longHref} />
        ))}
      </div>
    </div>
  );
}
