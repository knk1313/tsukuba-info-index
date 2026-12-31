type Point = readonly [x: number, y: number];

const TURNS = [0, 72, 144, 216, 288];
const n = (value: number) => Math.round(value * 100) / 100;

function turned([x, y]: Point, degrees: number): string {
  const angle = (degrees * Math.PI) / 180;
  return `${n(x * Math.cos(angle) - y * Math.sin(angle))} ${n(x * Math.sin(angle) + y * Math.cos(angle))}`;
}

const fiveTimes = (petal: (at: (x: number, y: number) => string) => string) => TURNS.map((turn) => petal((x, y) => turned([x, y], turn))).join("");

const HEART = fiveTimes((at) => `M0 0L${at(0, -4.6)}M0 0L${at(2.3, -3.2)}`);
const ANTHERS = fiveTimes((at) => `M${at(0, -5.4)}h.01M${at(2.7, -3.7)}h.01`);

export const FLOWER_MARKS: Readonly<Record<string, { petals: string }>> = {
  sakura: {
    petals: fiveTimes(
      (at) =>
        `M${at(0, -0.5)}C${at(-5, -3.5)} ${at(-7, -8.5)} ${at(-3.4, -13.5)}Q${at(-2.4, -14.4)} ${at(-1.5, -13.7)}L${at(0, -12.2)}L${at(1.5, -13.7)}Q${at(2.4, -14.4)} ${at(3.4, -13.5)}C${at(7, -8.5)} ${at(5, -3.5)} ${at(0, -0.5)}Z`,
    ),
  },
  ume: {
    petals: fiveTimes((at) => `M${at(-5.7, -8.2)}A5.7 5.7 0 1 1 ${at(5.7, -8.2)}A5.7 5.7 0 1 1 ${at(-5.7, -8.2)}Z`),
  },
};

export function flowerSvg(flower: string, written: boolean): string {
  const { petals } = FLOWER_MARKS[flower];
  const middle = written
    ? '<circle r="8.6" fill="var(--petal)"/>'
    : `<path d="${HEART}" stroke="var(--heart)" stroke-width="1.1" stroke-linecap="round"/><path d="${ANTHERS}" stroke="var(--heart)" stroke-width="2.1" stroke-linecap="round"/>`;
  return `<svg viewBox="-17 -17 34 34" aria-hidden="true" focusable="false"><path d="${petals}" fill="#fff" stroke="#fff" stroke-width="4.6" stroke-linejoin="round"/><path d="${petals}" fill="var(--petal)" stroke="var(--edge)" stroke-width="1.5" stroke-linejoin="round"/>${middle}</svg>`;
}
