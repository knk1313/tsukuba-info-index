import type { CSSProperties } from "react";
import { cx } from "@/components/cx";
import { BAND_AXIS, chartAxis, isOrdinaryDay, slotWords, weekWords, type HoursBand, type OpenDay, type OpenSlot } from "@/lib/open-hours";
import { addDays, tokyoToday } from "@/lib/search/dates";
import { OpenWeekDays } from "./OpenWeekDays";
import "./OpenWeek.css";

interface Axis {
  from: number;
  to: number;
}

const BAND_TICKS = [6, 12, 18, 24];

const place = (hour: number, { from, to }: Axis) => `${(((hour - from) / (to - from)) * 100).toFixed(2)}%`;

function slotStyle({ from, to }: OpenSlot, axis: Axis): CSSProperties {
  return { "--from": place(from / 60, axis), "--to": place(to / 60, axis) } as CSSProperties;
}

export function todayMarks(now: Date): Record<string, number> {
  const today = tokyoToday(now);
  return Object.fromEntries([today, addDays(today, 1)].filter(isOrdinaryDay).map((day) => [day, new Date(`${day}T00:00:00Z`).getUTCDay()]));
}

export function OpenWeek({ week, now }: { week: readonly OpenDay[]; now: Date }) {
  const axis = chartAxis(week);
  return (
    <div className="app__open">
      <p className="bu-entity__sr">{weekWords(week)}</p>
      <div className="app__open-chart" aria-hidden="true">
        <OpenWeekDays marks={todayMarks(now)} />
        <div className="app__open-axis">
          {axis.ticks.map((hour) => (
            <span key={hour} style={{ top: place(hour, axis) }}>
              {hour}時
            </span>
          ))}
        </div>
        <div className="app__open-days">
          {axis.ticks.slice(1, -1).map((hour) => (
            <i key={hour} style={{ top: place(hour, axis) }} />
          ))}
          {week.map((day, weekday) => (
            <div key={weekday} className={cx("app__open-day", day.note && "has-note")}>
              {day.slots.map((slot) => (
                <span key={slot.from} className="app__open-slot" style={slotStyle(slot, axis)} />
              ))}
              {(day.closed || day.note || day.slots.length === 0) && (
                <span className="app__open-word">
                  {day.closed ? <b>休</b> : day.slots.length === 0 && "記載なし"}
                  {day.note}
                </span>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function HoursBands({ bands }: { bands: readonly HoursBand[] }) {
  return (
    <div className="app__band">
      <p className="bu-place__sr">{bands.map(({ label, slots }) => `${label ? `${label} ` : ""}${slotWords(slots)}`).join("、")}</p>
      <div className="app__band-chart" aria-hidden="true">
        {bands.map(({ label, slots }) => (
          <div key={label} className="app__band-row">
            <span className="app__band-label">{label}</span>
            <span className="app__band-track">
              {BAND_TICKS.slice(1, -1).map((hour) => (
                <i key={hour} style={{ left: place(hour, BAND_AXIS) }} />
              ))}
              {slots.map((slot) => (
                <span key={slot.from} className="app__band-slot" style={slotStyle(slot, BAND_AXIS)} />
              ))}
            </span>
          </div>
        ))}
        <div className="app__band-axis">
          {BAND_TICKS.map((hour) => (
            <span key={hour} style={{ left: place(hour, BAND_AXIS) }}>
              {hour}時
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
