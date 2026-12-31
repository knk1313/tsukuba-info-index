import { SeasonYear as Year } from "@/area/SeasonYear";
import { sakuraKinds, seasonDateYears, seasonYear } from "@/lib/seasons/year";

export function SeasonYear({ now, shown }: { now: Date; shown: readonly string[] }) {
  const { months, today, rows } = seasonYear(now, shown);
  return <Year months={months} today={today} rows={rows} notes={[`${seasonDateYears()}の開催日と、花や紅葉の例年の見ごろから。次の日程がまだ出ていない催しもあります。`, sakuraKinds()]} />;
}
