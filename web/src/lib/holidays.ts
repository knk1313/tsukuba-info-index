const DAY_MS = 24 * 60 * 60 * 1000;

const FIXED: Record<string, string> = {
  "01-01": "元日",
  "02-11": "建国記念の日",
  "02-23": "天皇誕生日",
  "04-29": "昭和の日",
  "05-03": "憲法記念日",
  "05-04": "みどりの日",
  "05-05": "こどもの日",
  "08-11": "山の日",
  "11-03": "文化の日",
  "11-23": "勤労感謝の日",
};

const NTH_MONDAYS: Record<string, string> = {
  "1-2": "成人の日",
  "7-3": "海の日",
  "9-3": "敬老の日",
  "10-2": "スポーツの日",
};

const EQUINOXES = [
  { month: 3, base: 20.8431, name: "春分の日" },
  { month: 9, base: 23.2488, name: "秋分の日" },
];

function equinoxDay(year: number, base: number): number {
  return Math.floor(base + 0.242194 * (year - 1980) - Math.floor((year - 1980) / 4));
}

function namedHoliday(date: Date): string | null {
  const month = date.getUTCMonth() + 1;
  const day = date.getUTCDate();
  const fixed = FIXED[date.toISOString().slice(5, 10)];
  if (fixed) return fixed;
  if (date.getUTCDay() === 1) {
    const monday = NTH_MONDAYS[`${month}-${Math.ceil(day / 7)}`];
    if (monday) return monday;
  }
  return EQUINOXES.find((e) => e.month === month && equinoxDay(date.getUTCFullYear(), e.base) === day)?.name ?? null;
}

const shifted = (date: Date, days: number) => new Date(date.getTime() + days * DAY_MS);

export function holidayName(isoDate: string): string | null {
  const date = new Date(`${isoDate}T00:00:00Z`);
  const named = namedHoliday(date);
  if (named || date.getUTCDay() === 0) return named;
  for (let before = shifted(date, -1); namedHoliday(before); before = shifted(before, -1)) {
    if (before.getUTCDay() === 0) return "振替休日";
  }
  return namedHoliday(shifted(date, -1)) && namedHoliday(shifted(date, 1)) ? "国民の休日" : null;
}
