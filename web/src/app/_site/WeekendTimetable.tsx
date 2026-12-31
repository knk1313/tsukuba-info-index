import { WeekendTimetable as Timetable } from "@/area/WeekendTimetable";
import { WEEKEND_HREF } from "@/lib/home";
import type { Weekend } from "@/lib/weekend";
import { LONG_HEADING } from "./Calendar";

export function WeekendTimetable({ weekend }: { weekend: Weekend }) {
  return <Timetable weekend={weekend} longHeading={LONG_HEADING} longHref={WEEKEND_HREF} />;
}
