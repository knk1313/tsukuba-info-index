import { OpenWeek as OpenWeekView } from "@/area/OpenWeek";
import { isOrdinaryDay, type OpenDay } from "@/lib/open-hours";
import { closureNow } from "@/lib/search/closures";
import { addDays, tokyoToday } from "@/lib/search/dates";

export { HoursBands } from "@/area/OpenWeek";

export function todayMarks(now: Date, closedDays: string | null = null): Record<string, number> {
  const today = tokyoToday(now);
  const holds = (day: string) => isOrdinaryDay(day) && !closureNow(closedDays, null, day);
  return Object.fromEntries([today, addDays(today, 1)].filter(holds).map((day) => [day, new Date(`${day}T00:00:00Z`).getUTCDay()]));
}

export function OpenWeek({ week, now, closedDays = null }: { week: readonly OpenDay[]; now: Date; closedDays?: string | null }) {
  return <OpenWeekView week={week} marks={todayMarks(now, closedDays)} />;
}
