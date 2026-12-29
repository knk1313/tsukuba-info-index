import { tokyoToday } from "../search/dates";

export interface SeasonLook {
  slug: string;
  from: string;
  to: string;
  sky: string;
  ink: string;
  mountain: string;
  ridge: string;
}

const DARK_INK = "#08131a";
const LIGHT_INK = "#ffffff";

export const SEASON_LOOKS = [
  { slug: "newyear", from: "12-26", to: "01-10", sky: "#f8e0c9", ink: DARK_INK, mountain: "#8fa3b1", ridge: "#8096a6" },
  { slug: "winter", from: "01-11", to: "01-31", sky: "#d9e8f1", ink: DARK_INK, mountain: "#93a9ba", ridge: "#829aad" },
  { slug: "ume", from: "02-01", to: "03-14", sky: "#f3ecdf", ink: DARK_INK, mountain: "#a3b5a9", ridge: "#93a79a" },
  { slug: "sakura", from: "03-15", to: "04-14", sky: "#dcebf3", ink: DARK_INK, mountain: "#95aebf", ridge: "#86a1b3" },
  { slug: "koinobori", from: "04-15", to: "05-10", sky: "#d3e9f0", ink: DARK_INK, mountain: "#83ab8d", ridge: "#749d7f" },
  { slug: "taue", from: "05-11", to: "05-31", sky: "#dceef0", ink: DARK_INK, mountain: "#7fa68b", ridge: "#70987d" },
  { slug: "tsuyu", from: "06-01", to: "07-14", sky: "#cfdadf", ink: DARK_INK, mountain: "#a5b8bf", ridge: "#98adb5" },
  { slug: "natsumatsuri", from: "07-15", to: "08-31", sky: "#2c3f66", ink: LIGHT_INK, mountain: "#1f2e4f", ridge: "#1a2745" },
  { slug: "autumn", from: "09-01", to: "10-19", sky: "#f1d9ac", ink: DARK_INK, mountain: "#98a08a", ridge: "#8a937d" },
  { slug: "koyo", from: "10-20", to: "11-30", sky: "#e6eef0", ink: DARK_INK, mountain: "#b58a72", ridge: "#a67c65" },
  { slug: "illumination", from: "12-01", to: "12-25", sky: "#2b3a6a", ink: LIGHT_INK, mountain: "#1e2a52", ridge: "#192447" },
] as const satisfies readonly SeasonLook[];

export type SeasonLookSlug = (typeof SEASON_LOOKS)[number]["slug"];

export function seasonLook(now: Date): (typeof SEASON_LOOKS)[number] {
  const day = tokyoToday(now).slice(5);
  return SEASON_LOOKS.find(({ from, to }) => (from <= to ? from <= day && day <= to : from <= day || day <= to))!;
}
