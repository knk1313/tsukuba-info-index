import type { ReactNode } from "react";
import { AreaLinks } from "../area/AreaLinks";
import { Calendar, DayStrip } from "../area/Calendar";
import type { CalendarDay, CalendarEntry } from "../area/calendarDays";
import { CategoryLinks } from "../area/CategoryLinks";
import { CompoundPlaces } from "../area/CompoundPlaces";
import { EndedNotice } from "../area/EndedNotice";
import { EventDateRow, EventDateRows, type DateRow } from "../area/EventDateRows";
import { FacilityIndex, type FacilityIndexCity } from "../area/FacilityIndex";
import { MapLink } from "../area/MapLink";
import { NextStep } from "../area/NextStep";
import { NoEvents } from "../area/NoEvents";
import { ParkMapLink } from "../area/ParkMapLink";
import { VenueEvents } from "../area/VenueEvents";
import { WeekendTimetable, type WeekendDay } from "../area/WeekendTimetable";
import type { CanvasGroup } from "./types";

function group(id: string, title: string, slots: [string, () => ReactNode][], minSlotWidth = 340): CanvasGroup {
  return { id, title, comparisons: [{ id: "state", title: "状態", minSlotWidth, slots: slots.map(([label, render]) => ({ label, render })) }] };
}

const entry = (id: string, name: string, over: Partial<CalendarEntry> = {}): CalendarEntry => ({ id, name, href: "#", times: ["10:00〜12:00"], city: "中央", kids: false, free: false, rescheduled: false, ...over });
const entries = [entry("a", "星空の観察会", { kids: true, free: true }), entry("b", "冬の音楽会", { times: ["14:00〜16:00"], rescheduled: true })];
const day = (date: number, over: Partial<CalendarDay> = {}): CalendarDay => ({ date: `2027-01-${String(date).padStart(2, "0")}`, month: 1, day: date, weekday: (date + 4) % 7, holiday: null, past: false, today: false, entries: [], ...over });
const days = [day(3), day(4, { today: true, entries }), day(5), day(6, { entries: [entry("c", "読み聞かせ", { kids: true })] }), day(7), day(8), day(9, { entries })];
const calendar = (
  <Calendar title="イベントカレンダー" breadcrumbs={[{ label: "ホーム", href: "#" }, { label: "カレンダー" }]} longHeading="長期の展示など" days={days} months={[{ id: "m-2027-01", label: "2027年1月", weeks: [[...days]] }]} long={[entry("d", "企画展", { times: ["2027/1/5〜3/28"] })]} />
);

const saturday: WeekendDay = {
  date: "2027-01-09", month: 1, day: 9, weekday: 6, holiday: null, past: false, today: false, more: 3, longRun: false,
  timed: [{ ...entries[0], marks: [{ left: 11, width: 22, early: false, late: false }] }, { ...entries[1], marks: [{ left: 55, width: null, early: false, late: false }] }],
  others: [entry("e", "作品展", { times: ["1/6〜1/12"] })],
};
const sunday: WeekendDay = { ...saturday, date: "2027-01-10", day: 10, weekday: 0, timed: [], others: [], more: 0 };

const row: DateRow = { href: "#", name: "星空の観察会", from: "2027-01-09", to: "2027-01-09", weekday: 6, holiday: false, yearFrom: "2027-12-28", running: null, badge: null, time: "10:00〜12:00", venue: "中央公園", city: "中央", free: true };
const dateRows: DateRow[] = [
  row,
  { ...row, name: "冬の音楽会", from: "2027-01-10", to: "2027-01-10", weekday: 0, badge: { label: "中止", tone: "danger" }, free: false },
  { ...row, name: "企画展", from: "2026-12-01", to: "2027-02-28", running: "開催中", time: null },
];
const rows = (list: DateRow[]) => (
  <EventDateRows>
    {list.map((item) => (
      <EventDateRow key={item.name} row={item} />
    ))}
  </EventDateRows>
);

const cities: FacilityIndexCity[] = [
  { slug: "center", name: "中央", count: 2, kinds: [{ slug: "library", name: "図書館", facilities: [{ id: "a", name: "中央図書館", href: "#" }, { id: "b", name: "駅前図書室", href: "#" }] }] },
];
const places = [{ id: "a", name: "テニスコート", href: "#", category: "体育館・スポーツ施設", municipality: "中央" }];
const categories = [{ slug: "library", name: "図書館" }, { slug: "sports", name: "体育館" }];
const areas = [{ key: "a", name: "駅前", href: "#" }, { key: "b", name: "学園", href: "#" }];

export const AREA_SCHEDULE_GROUPS: readonly CanvasGroup[] = [
  group("area-calendar", "Calendar", [["月の表と日ごとの一覧", () => calendar]], 900),
  group("area-day-strip", "DayStrip", [["1週間", () => <DayStrip days={days} />], ["催しなし", () => <DayStrip days={[day(3), day(4, { today: true }), day(5)]} />]]),
  group("area-weekend-timetable", "WeekendTimetable", [
    ["2日", () => <WeekendTimetable weekend={{ days: [saturday, sunday], opened: saturday.date, axis: { from: 9, to: 18 } }} longHeading="長期の展示など" longHref="#" />],
    ["長期だけの日", () => <WeekendTimetable weekend={{ days: [{ ...sunday, longRun: true }], opened: sunday.date, axis: { from: 9, to: 18 } }} longHeading="長期の展示など" longHref="#" />],
  ], 420),
  group("area-event-date-rows", "EventDateRows", [["1日と中止と期間", () => rows(dateRows)], ["名前だけ", () => rows([{ ...row, time: null, venue: null, city: null, free: false }])]]),
  group("area-venue-events", "VenueEvents", [["会場の一覧", () => <VenueEvents venues={[{ key: "a", name: "文化会館", href: "#", events: dateRows.map((item) => ({ ...item, key: item.name })) }, { key: "b", name: "体育館", href: null, events: [{ ...row, key: "b" }] }]} />]]),
  group("area-next-step", "NextStep", [
    ["公式サイト", () => <NextStep step={{ href: "https://example.jp", label: "公式サイトでくわしく見る", outbound: "official" }} />],
    ["予約", () => <NextStep step={{ href: "https://example.jp", label: "申込・予約のページへ進む", outbound: "reserve" }} />],
  ]),
  group("area-ended-notice", "EndedNotice", [["終了", () => <EndedNotice held city={{ slug: "center", name: "中央" }} />], ["開催日を過ぎた", () => <EndedNotice held={false} city={null} />]]),
  group("area-map-link", "MapLink", [["地図で見る", () => <MapLink name="中央公園" address="中央1-1" city={null} />], ["名前つき", () => <MapLink name="中央公園" address="中央1-1" city={null} named />]]),
  group("area-area-links", "AreaLinks", [["2つ", () => <AreaLinks areas={areas} />], ["1つ", () => <AreaLinks areas={areas.slice(0, 1)} />]]),
  group("area-category-links", "CategoryLinks", [
    ["すべて", () => <CategoryLinks path="/facilities" label="公共施設" categories={categories} current={[]} />],
    ["1つを表示中", () => <CategoryLinks path="/facilities" label="公共施設" categories={categories} current={["library"]} />],
  ]),
  group("area-compound-places", "CompoundPlaces", [["1件", () => <CompoundPlaces name="中央公園" places={places} />], ["2件", () => <CompoundPlaces name="中央公園" places={[...places, { ...places[0], id: "b", name: "体育館" }]} />]]),
  group("area-park-map-link", "ParkMapLink", [["地図への入口", () => <ParkMapLink href="#" label="公園マップ" />], ["長い名前", () => <ParkMapLink href="#" label="公園と広場の地図を開く" />]], 420),
  group("area-no-events", "NoEvents", [["今月へ", () => <NoEvents monthHref="#" listHref="#" />], ["条件をクリア", () => <NoEvents monthHref={null} listHref="#" />]]),
  group("area-facility-index", "FacilityIndex", [
    ["一覧", () => <FacilityIndex title="公共施設一覧" breadcrumbs={[{ label: "ホーム", href: "#" }, { label: "一覧" }]} jumpLabel="地区" cities={cities} />],
    ["なし", () => <FacilityIndex title="公共施設一覧" breadcrumbs={[{ label: "ホーム", href: "#" }, { label: "一覧" }]} jumpLabel="地区" cities={[]} />],
  ]),
];
