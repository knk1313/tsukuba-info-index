import type { ReactNode } from "react";
import "./FactTable.css";

export interface Fact {
  term: string;
  value: ReactNode;
}

export function FactDetail({ children }: { children: ReactNode }) {
  return <span className="app__fact-detail">{children}</span>;
}

export function FactTable({ facts, hideEmpty = false }: { facts: readonly Fact[]; hideEmpty?: boolean }) {
  if (hideEmpty && facts.length === 0) return null;
  return (
    <dl className="app__facts">
      {facts.map((fact) => (
        <div key={fact.term}>
          <dt>{fact.term}</dt>
          <dd>{fact.value}</dd>
        </div>
      ))}
    </dl>
  );
}
