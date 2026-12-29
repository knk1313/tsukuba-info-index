import Link from "next/link";
import type { CSSProperties } from "react";
import { cx } from "@/components/cx";
import { sakuraKinds, seasonDateYears, seasonYear, type YearRow } from "@/lib/seasons/year";
import "./SeasonYear.css";

function Row({ row }: { row: YearRow }) {
  const className = cx("app__year-row", row.on && "is-on", !row.href && "is-plain");
  const content = (
    <>
      <span className="app__year-name">{row.name}</span>
      <span className="app__year-when">
        {row.when}
        {row.on && <span className="bu-entity__sr">（いま時期）</span>}
      </span>
      <span className="app__year-track" aria-hidden="true">
        {row.marks.map(({ left, width, state }) => (
          <span key={left} className={`app__year-mark is-${state}`} style={{ "--left": `${left.toFixed(2)}%`, width: `${width.toFixed(2)}%` } as CSSProperties} />
        ))}
      </span>
    </>
  );
  if (!row.href) return <div className={className}>{content}</div>;
  return row.href.startsWith("#") ? (
    <a className={className} href={row.href}>
      {content}
    </a>
  ) : (
    <Link className={className} href={row.href}>
      {content}
    </Link>
  );
}

export function SeasonYear({ now, shown }: { now: Date; shown: readonly string[] }) {
  const { months, today, rows } = seasonYear(now, shown);
  return (
    <section id="year" className="app__detail">
      <h2>季節のカレンダー</h2>
      <div className="app__year">
        <div className="app__year-axis" aria-hidden="true">
          {months.map((month) => (
            <span key={month}>
              {month}
              <span className="app__year-unit">月</span>
            </span>
          ))}
        </div>
        <ul className="app__year-rows">
          {rows.map((row) => (
            <li key={row.slug}>
              <Row row={row} />
            </li>
          ))}
        </ul>
        <div className="app__year-today" aria-hidden="true">
          <span style={{ left: `${today.toFixed(2)}%` }}>
            <span>今日</span>
          </span>
        </div>
      </div>
      <p className="app__guide-note">{`${seasonDateYears()}の開催日と、花や紅葉の例年の見ごろから。次の日程がまだ出ていない催しもあります。`}</p>
      <p className="app__guide-note">{sakuraKinds()}</p>
    </section>
  );
}
