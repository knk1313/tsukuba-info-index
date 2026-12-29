import { getEventStatus } from "@/components/EventCard";
import { toEventSummary, type EventRow } from "../search/mappers";
import { loadSeasonEvents } from ".";

export interface SeasonTheme {
  slug: string;
  name: string;
  eventWords: readonly string[];
  otherThings?: readonly string[];
}

export interface ShownTheme {
  theme: SeasonTheme;
  events: EventRow[];
}

export const SEASON_THEMES: readonly SeasonTheme[] = [
  { slug: "newyear", name: "初詣と初日の出", eventWords: ["初詣", "新年祈祷", "正月", "絵馬", "鏡開き", "初日の出", "元旦"] },
  { slug: "dezomeshiki", name: "出初式", eventWords: ["出初式", "新春市長特別点検"] },
  { slug: "dondoyaki", name: "どんど焼き", eventWords: ["どんど焼き", "どんと焼き"] },
  { slug: "illumination", name: "イルミネーション", eventWords: ["イルミネーション", "ウインターフェスティバル"] },
  { slug: "setsubun", name: "節分", eventWords: ["節分"] },
  { slug: "hinamatsuri", name: "ひなまつり", eventWords: ["ひなまつり", "ひな祭り", "雛"] },
  { slug: "koinobori", name: "鯉のぼり", eventWords: ["鯉のぼり", "こいのぼり"] },
  { slug: "natsumatsuri", name: "夏祭り・盆踊り", eventWords: ["夏祭り", "夏まつり", "盆踊り", "納涼", "まつりつくば"] },
  { slug: "hanabi", name: "花火", eventWords: ["花火"] },
  { slug: "koyo", name: "紅葉", eventWords: ["紅葉", "もみじまつり"] },
  { slug: "christmas", name: "クリスマス", eventWords: ["クリスマス"], otherThings: ["クリスマスローズ"] },
];

const firstEnd = ({ events }: ShownTheme) => events.map((event) => event.next_ends_on).sort()[0];

export async function loadSeasonThemes(search: (word: string) => Promise<{ items: EventRow[] }>, now: Date): Promise<ShownTheme[]> {
  const isOver = (row: EventRow) => getEventStatus(toEventSummary(row), now.toISOString()) === "ended";
  const all = await Promise.all(
    SEASON_THEMES.map(async (theme) => {
      const found = await loadSeasonEvents(theme, search);
      return { theme, events: found.filter((row) => !isOver(row) && !theme.otherThings?.some((word) => row.name.includes(word))) };
    }),
  );
  return all.filter(({ events }) => events.length > 0).sort((a, b) => firstEnd(a).localeCompare(firstEnd(b)));
}
