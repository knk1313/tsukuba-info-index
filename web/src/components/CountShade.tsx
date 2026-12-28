import "./CountShade.css";

export type ShadeSteps = readonly [number, number, number, number];

export function shadeLevel(count: number, steps: ShadeSteps): number {
  return steps.filter((from) => count >= from).length;
}

export function shadeClass(count: number, steps: ShadeSteps): string {
  return `bu-shade is-level${shadeLevel(count, steps)}`;
}

export function shadeLabels(steps: ShadeSteps): string[] {
  return ["0件", ...steps.map((from, index) => (index === steps.length - 1 ? `${from}件以上` : `${from}〜${steps[index + 1] - 1}件`))];
}

export function ShadeLegend({ label, steps, withZero = false }: { label: string; steps: ShadeSteps; withZero?: boolean }) {
  return (
    <div className="bu-shade-legend">
      <span>{label}</span>
      <ul>
        {shadeLabels(steps)
          .map((text, level) => ({ text, level }))
          .filter(({ level }) => level > 0 || withZero)
          .map(({ text, level }) => (
            <li key={level}>
              <span className={`bu-shade-legend__swatch bu-shade is-level${level}`} />
              {text}
            </li>
          ))}
      </ul>
    </div>
  );
}
