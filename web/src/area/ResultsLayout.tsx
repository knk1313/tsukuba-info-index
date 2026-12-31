import type { ReactNode } from "react";
import "./ResultsLayout.css";

export function ResultsLayout({ filter, children }: { filter: ReactNode; children: ReactNode }) {
  return (
    <div className="app__events">
      {filter}
      <ResultsColumn>{children}</ResultsColumn>
    </div>
  );
}

export function ResultsColumn({ children }: { children: ReactNode }) {
  return <div className="app__events-main">{children}</div>;
}

export function ResultsBar({ summary, sort }: { summary: ReactNode; sort: ReactNode }) {
  return (
    <div className="app__events-bar">
      <span>{summary}</span>
      {sort}
    </div>
  );
}
