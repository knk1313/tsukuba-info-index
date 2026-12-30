import { facilitiesWithoutNotes, facilityNames, parkingSpaces } from "../place-facts";
import type { Metadata } from "next";
import { OG_IMAGE, SITE_NAME } from "./config";
import { searchedName } from "../regions";
import type { RawParams } from "../search/params";

const CONDITION_NAMES = new Set(["q", "city", "category", "date", "fee", "amenity", "sort"]);
const MAX_PAGE = 1000;

function conditions(params: RawParams): [string, string[]][] {
  return Object.entries(params)
    .filter(([name]) => CONDITION_NAMES.has(name))
    .map(([name, value]): [string, string[]] => [name, (typeof value === "string" ? [value] : [...(value ?? [])]).filter((v) => v !== "")])
    .filter(([, values]) => values.length > 0);
}

function pageNumber(params: RawParams): number {
  const raw = params.page;
  const value = Number(typeof raw === "string" ? raw : raw?.[0]);
  return Number.isInteger(value) && value > 1 && value <= MAX_PAGE ? value : 1;
}

export function title(text: string): string {
  return `${text} | ${SITE_NAME}`;
}

export interface ListLanding {
  query: string;
  heading: string;
  title: string;
  lead: string;
  tail: string;
}

export interface LandingOptions {
  subject: string | null;
  categories: readonly { slug: string; name: string }[];
  weekend: { from: string; to: string } | null;
}

const WEEKDAYS = ["日", "月", "火", "水", "木", "金", "土"];

function dayLabel(isoDate: string, withMonth: boolean): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  const weekday = WEEKDAYS[new Date(Date.UTC(year, month - 1, day)).getUTCDay()];
  return `${withMonth ? `${month}/` : ""}${day}(${weekday})`;
}

export function daysLabel({ from, to }: { from: string; to: string }): string {
  if (from === to) return dayLabel(from, true);
  return `${dayLabel(from, true)}・${dayLabel(to, from.slice(0, 7) !== to.slice(0, 7))}`;
}

const WEEKEND_CATEGORY = "kids";

function weekendLanding(query: string, phrase: string, days: string, filters: string): ListLanding {
  return {
    query,
    heading: `今週末の${phrase} ${days}`,
    title: `つくば周辺の今週末の${phrase}【${days}】`,
    lead: `つくば市と周辺の市町村で今週末（${days}）に開かれる${phrase}`,
    tail: `を、${filters}で探せます。出典と最終確認日時つきです。`,
  };
}

export function listLanding(params: RawParams, { subject, categories, weekend }: LandingOptions): ListLanding | null {
  const given = conditions(params);
  if (given.length === 2 && given.every(([, values]) => values.length === 1)) {
    const { date, category: slug } = Object.fromEntries(given.map(([key, values]) => [key, values[0]]));
    const kids = slug === WEEKEND_CATEGORY ? categories.find((c) => c.slug === slug) : undefined;
    return date === "weekend" && kids && weekend && subject
      ? weekendLanding(`date=weekend&category=${kids.slug}`, `${kids.name}の${subject}`, daysLabel(weekend), "市町村、料金")
      : null;
  }
  if (given.length !== 1 || given[0][1].length !== 1) return null;
  const [name, [value]] = given[0];
  if (name === "date" && value === "weekend" && weekend && subject) {
    return weekendLanding("date=weekend", subject, daysLabel(weekend), "市町村、種類、料金");
  }
  const category = name === "category" ? categories.find((c) => c.slug === value) : undefined;
  if (!category) return null;
  const query = `category=${category.slug}`;
  if (subject) {
    const phrase = category.name.endsWith(subject) ? category.name : `${category.name}の${subject}`;
    return {
      query,
      heading: `${phrase}を探す`,
      title: `つくば周辺の${phrase}`,
      lead: `つくば市と周辺の市町村で開かれる${phrase}`,
      tail: "を、開催日、市町村、料金で探せます。出典と最終確認日時つきです。",
    };
  }
  const words = searchedName(category);
  return {
    query,
    heading: `${words}を探す`,
    title: `つくば周辺の${words}`,
    lead: `つくば市と周辺の市町村の${words}`,
    tail: "を、市町村や設備で探せます。出典と最終確認日時つきです。",
  };
}

export interface ListLandingState {
  landing: ListLanding | null;
  count: number;
  shownPage?: number;
}

export function namesPageNumber(params: RawParams, landing: ListLanding | null): boolean {
  return pageNumber(params) > 1 && (landing !== null || conditions(params).length === 0);
}

export function listMetadata(
  path: string,
  params: RawParams,
  heading: string,
  description: string,
  { landing, count, shownPage }: ListLandingState = { landing: null, count: 0 },
): Metadata {
  const page = namesPageNumber(params, landing) ? (shownPage ?? pageNumber(params)) : 1;
  const given = conditions(params);
  const sortOnly = given.length > 0 && given.every(([name]) => name === "sort");
  const filtered = given.length > 0 && !sortOnly && !landing;
  const base = landing ? `${path}?${landing.query}` : path;
  const canonical = page > 1 ? `${base}${landing ? "&" : "?"}page=${page}` : base;
  const shown = landing ? landing.title : heading;
  const fullTitle = title(page > 1 ? `${shown}（${page}ページ目）` : shown);
  const text = landing ? `${landing.lead}${count > 0 ? `${count}件` : ""}${landing.tail}` : description;
  return {
    title: fullTitle,
    description: text,
    alternates: { canonical },
    robots: filtered || (landing && count === 0) ? { index: false, follow: true } : undefined,
    openGraph: { title: fullTitle, description: text, url: canonical, siteName: SITE_NAME, locale: "ja_JP", type: "website", images: [OG_IMAGE] },
    twitter: { card: "summary_large_image", title: fullTitle, description: text, images: [OG_IMAGE.url] },
  };
}

export function detailMetadata(path: string, heading: string, description: string, archived: boolean): Metadata {
  const fullTitle = title(heading);
  return {
    title: fullTitle,
    description,
    alternates: { canonical: path },
    robots: archived ? { index: false, follow: true } : undefined,
    openGraph: { title: fullTitle, description, url: path, siteName: SITE_NAME, locale: "ja_JP", type: "article" },
    twitter: { card: "summary_large_image", title: fullTitle, description },
  };
}

export interface EventFacts {
  name: string;
  city: string | null;
  dateText: string | null;
  venue: string | null;
  feeText: string | null;
}

export function eventDescription(facts: EventFacts): string {
  const parts = [
    facts.dateText ? `日時：${facts.dateText}` : null,
    facts.venue || facts.city ? `場所：${[facts.venue, facts.city].filter(Boolean).join("、")}` : null,
    facts.feeText ? `料金：${facts.feeText}` : null,
  ].filter(Boolean);
  const lead = `${facts.city ?? "つくば周辺"}で開かれる「${facts.name}」の開催情報。`;
  return `${lead}${parts.join("。")}${parts.length ? "。" : ""}出典と最終確認日時を確かめられます。`;
}

function headingPlace(name: string, details: readonly (string | null)[]): string {
  const known = details.filter(Boolean);
  return known.length ? `${name}（${known.join("・")}）` : name;
}

const HEADING_WIDTH = 32;

function textWidth(text: string): number {
  return [...text].reduce((sum, char) => sum + (/[ -~｡-ﾟ]/.test(char) ? 0.5 : 1), 0);
}

function firstFitting(headings: readonly string[]): string {
  return headings.find((heading) => textWidth(heading) <= HEADING_WIDTH) ?? headings[headings.length - 1];
}

function cityUnlessNamed(name: string, city: string | null): string | null {
  const plain = (text: string) => text.normalize("NFKC").replaceAll("ヶ", "ケ");
  return city && plain(name).includes(plain(city)) ? null : (city ?? "つくば周辺");
}

const FACTS_BY_NEED: readonly (string | null)[] = ["利用時間", "予約", "駐車場", "休み", "料金"];

function withoutLeastNeeded(facts: readonly (string | null)[]): (string | null)[] {
  const rank = (fact: string | null) => (FACTS_BY_NEED.includes(fact) ? FACTS_BY_NEED.indexOf(fact) : FACTS_BY_NEED.length);
  const least = facts.reduce((found, fact, index) => (rank(fact) >= rank(facts[found]) ? index : found), 0);
  return facts.filter((_, index) => index !== least);
}

export interface EventHeading {
  name: string;
  city: string | null;
  startsOn: string | null;
  endsOn: string | null;
  ended?: boolean;
}

function monthDay(date: string): string {
  const [, month, day] = date.split("-").map(Number);
  return `${month}/${day}`;
}

function yearOf(date: string): string {
  return date.slice(0, 4);
}

function datedText(name: string, startsOn: string, endsOn: string): string {
  const withinAYear = endsOn < `${Number(yearOf(startsOn)) + 1}${startsOn.slice(4)}`;
  const named = name.normalize("NFKC").includes(yearOf(startsOn)) && withinAYear;
  const dated = (date: string) => (named ? monthDay(date) : `${yearOf(date)}/${monthDay(date)}`);
  if (startsOn === endsOn) return dated(startsOn);
  return `${dated(startsOn)}〜${yearOf(startsOn) === yearOf(endsOn) ? monthDay(endsOn) : dated(endsOn)}`;
}

export function eventHeading({ name, city, startsOn, endsOn, ended = false }: EventHeading): string {
  const dated = ended && endsOn ? `${datedText(name, endsOn, endsOn)}終了` : startsOn && datedText(name, startsOn, endsOn ?? startsOn);
  const shortCity = cityUnlessNamed(name, city);
  return firstFitting([
    headingPlace(name, [city ?? "つくば周辺", dated]),
    headingPlace(name, [shortCity, dated]),
    `${dated ? `【${dated}】` : ""}${headingPlace(name, [shortCity])}`,
  ]);
}

export interface PlaceFacts {
  name: string;
  city: string | null;
  category: string | null;
  categorySlug?: string | null;
  address: string | null;
  hours: string | null;
  closed?: string | null;
  fee?: string | null;
  reservation?: string | null;
  parking?: string | null;
  access?: string | null;
  play?: { playground?: string; sandbox?: string } | null;
  facilities?: string | null;
}

const HEADING_FACTS = 3;
const BOOKED_CATEGORY = "sports";
const NO_BOOKING = /^(?:(?:席の)?予約(?:なし|は?(?:不要|いらない)|はできない)|イベントのときだけ)/;

function parkWords(facilities: readonly string[], parking: boolean): string[] {
  return parking ? [...facilities.slice(0, HEADING_FACTS - 1), "駐車場"] : [...facilities];
}

export function placeHeading(facts: Pick<PlaceFacts, "name" | "city" | "categorySlug" | "hours" | "closed" | "fee" | "reservation" | "parking" | "facilities">): string {
  const fee = facts.fee?.trim() ? "料金" : null;
  const reservation = facts.reservation?.trim() && !NO_BOOKING.test(facts.reservation.trim()) ? "予約" : null;
  const facilities = facilityNames(facts.facilities);
  const known = facilities.length ? parkWords(facilities, facts.parking === "yes") : [
    facts.hours?.trim() ? "利用時間" : null,
    facts.closed?.trim() ? "休み" : null,
    ...(facts.categorySlug === BOOKED_CATEGORY ? [reservation, fee] : [fee, reservation]),
    facts.parking === "yes" ? "駐車場" : null,
  ].filter(Boolean);
  const heading = (city: string | null, shown: readonly (string | null)[]) =>
    `${headingPlace(facts.name, [city])}${shown.length ? `の${shown.join("・")}` : ""}`;
  const shortCity = cityUnlessNamed(facts.name, facts.city);
  const three = known.slice(0, HEADING_FACTS);
  const two = three.length > 1 ? withoutLeastNeeded(three) : three;
  const besidesParking = two.filter((fact) => fact !== "駐車場");
  const one = besidesParking.length === 1 ? besidesParking : two.length > 1 ? withoutLeastNeeded(two) : two;
  return firstFitting([heading(facts.city ?? "つくば周辺", three), ...[three, two, one, two].map((shown) => heading(shortCity, shown))]);
}

function parkingText(parking: string | null | undefined, access: string | null | undefined): string | null {
  if (parking === "no") return "なし";
  if (parking !== "yes") return null;
  return parkingSpaces(access) ?? "あり";
}

const DESCRIPTION_LENGTH = 160;
const FACT_LENGTH = 60;

function shortened(text: string | null | undefined): string | null {
  const line = text?.trim().replace(/。?\n/g, "、").replace(/。$/, "");
  if (!line) return null;
  return line.length > FACT_LENGTH ? `${line.slice(0, FACT_LENGTH - 1)}…` : line;
}

function firstSentence(text: string | null | undefined): string | null {
  return text?.split("。")[0] ?? null;
}

function facilitiesText(facilities: string | null | undefined): string | null {
  if (!facilities || facilities.length <= FACT_LENGTH) return facilities ?? null;
  return facilitiesWithoutNotes(facilities);
}

export function placeDescription(facts: PlaceFacts): string {
  const booked = facts.categorySlug === BOOKED_CATEGORY;
  const play = [facts.play?.playground === "yes" ? "遊具" : null, facts.play?.sandbox === "yes" ? "砂場" : null].filter(Boolean);
  const parts: [string, string | null | undefined, (string | null)?][] = [
    ["施設", facilitiesText(facts.facilities)],
    ["利用時間", facts.hours],
    ["休み", facts.closed],
    ["料金", booked ? firstSentence(facts.fee) : facts.fee],
    ["予約", facts.reservation, booked ? firstSentence(facts.reservation) : null],
    ["駐車場", parkingText(facts.parking, facts.access)],
    ["遊び場", play.join("、")],
    ["住所", facts.address],
  ];
  let text = `${facts.city ?? "つくば周辺"}の${facts.category ?? "施設"}「${facts.name}」の情報。`;
  for (const [term, ...versions] of parts) {
    const sentences = versions.map(shortened).map((fact) => (fact ? `${term}：${fact}。` : ""));
    text += sentences.find((sentence) => sentence && text.length + sentence.length <= DESCRIPTION_LENGTH) ?? "";
  }
  return text;
}

export function regionMetadata(
  path: string,
  heading: string,
  description: string,
  indexable: boolean,
  page = 1,
): Metadata {
  const canonical = page > 1 ? `${path}?page=${page}` : path;
  const fullTitle = title(page > 1 ? `${heading}（${page}ページ目）` : heading);
  return {
    title: fullTitle,
    description,
    alternates: { canonical },
    robots: indexable ? undefined : { index: false, follow: true },
    openGraph: { title: fullTitle, description, url: canonical, siteName: SITE_NAME, locale: "ja_JP", type: "website", images: [OG_IMAGE] },
    twitter: { card: "summary_large_image", title: fullTitle, description, images: [OG_IMAGE.url] },
  };
}
