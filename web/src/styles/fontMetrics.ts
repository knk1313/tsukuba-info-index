export type FontMetrics = { ascent: number; descent: number; emTop: number; emBottom: number };

export const NOTO_SANS_JP_METRICS: FontMetrics = { ascent: 1160, descent: 288, emTop: 880, emBottom: 120 };

const percent = (units: number) => `${Math.round(units * 1000) / 10000}%`;

export function overrideMetrics({ ascent, descent, emTop, emBottom }: FontMetrics) {
  const total = ascent + descent;
  const middle = (emTop - emBottom) / 2;
  return { ascent: percent(total / 2 + middle), descent: percent(total / 2 - middle) };
}

const TARGET = /[\\/]@fontsource[\\/]noto-sans-jp[\\/](400|700)\.css(\?.*)?$/;

export function centerNotoSansJp() {
  const { ascent, descent } = overrideMetrics(NOTO_SANS_JP_METRICS);
  const descriptors = `  ascent-override: ${ascent};\n  descent-override: ${descent};\n  line-gap-override: 0%;\n`;
  return {
    name: "center-noto-sans-jp",
    enforce: "pre" as const,
    transform(code: string, id: string): string | undefined {
      if (!TARGET.test(id)) return undefined;
      return code.replace(/@font-face \{\n/g, (head) => head + descriptors);
    },
  };
}
