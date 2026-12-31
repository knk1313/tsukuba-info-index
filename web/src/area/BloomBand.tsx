import type { CSSProperties } from "react";
import { cx } from "../components/cx";
import "./BloomBand.css";

export interface BandRow {
  label: string;
  when: string;
  where: string;
  start: number;
  length: number;
  on: boolean;
}

export interface BloomBandData {
  months: { month: number; thirds: string[] }[];
  count: number;
  today: number | null;
  rows: BandRow[];
}

export function BloomBand({ band }: { band: BloomBandData }) {
  const { months, count, today, rows } = band;
  const percent = (thirds: number) => `${((thirds / count) * 100).toFixed(2)}%`;
  return (
    <div className={cx("app__bloom", today !== null && "has-today")} style={{ "--thirds": count } as CSSProperties}>
      <div className="app__bloom-axis" aria-hidden="true">
        {months.map(({ month, thirds }) => (
          <span key={month} className="app__bloom-month" style={{ gridColumn: `span ${thirds.length}` }}>
            {month}月
          </span>
        ))}
        {months.flatMap(({ month, thirds }) => thirds.map((third) => <span key={`${month}${third}`}>{third}</span>))}
      </div>
      <dl className="app__bloom-rows">
        {rows.map(({ label, when, where, start, length, on }) => (
          <div key={`${label}-${when}`} className={cx("app__bloom-row", on && "is-on")}>
            <dt className="app__bloom-name">
              {label}
              {on && <span className="bu-entity__sr">（いま時期）</span>}
            </dt>
            <dd className="app__bloom-track" aria-hidden="true">
              <span style={{ left: percent(start), width: percent(length) }} />
            </dd>
            <dd className="app__bloom-when">{when}</dd>
            <dd className="app__bloom-where">{where}</dd>
          </div>
        ))}
      </dl>
      {today !== null && (
        <div className="app__bloom-today" aria-hidden="true">
          <span style={{ left: percent(today) }}>
            <span>今日</span>
          </span>
        </div>
      )}
    </div>
  );
}
