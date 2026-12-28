import type { SeasonFact } from "@/lib/seasons";

export function SeasonFacts({ facts }: { facts: readonly SeasonFact[] }) {
  if (facts.length === 0) return null;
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
