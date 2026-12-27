import type { Metadata } from "next";
import { OG_IMAGE, SITE_NAME } from "./config";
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
  return {
    query,
    heading: `${category.name}を探す`,
    title: `つくば周辺の${category.name}`,
    lead: `つくば市と周辺の市町村の${category.name}`,
    tail: "を、市町村や設備で探せます。出典と最終確認日時つきです。",
  };
}

export interface ListLandingState {
  landing: ListLanding | null;
  count: number;
}

export function listMetadata(
  path: string,
  params: RawParams,
  heading: string,
  description: string,
  { landing, count }: ListLandingState = { landing: null, count: 0 },
): Metadata {
  const page = pageNumber(params);
  const given = conditions(params);
  const sortOnly = given.length > 0 && given.every(([name]) => name === "sort");
  const filtered = given.length > 0 && !sortOnly && !landing;
  const base = landing ? `${path}?${landing.query}` : path;
  const paged = page > 1 && !filtered && !sortOnly;
  const canonical = paged ? `${base}${landing ? "&" : "?"}page=${page}` : base;
  const shown = landing ? landing.title : heading;
  const fullTitle = title(paged ? `${shown}（${page}ページ目）` : shown);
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

export interface PlaceFacts {
  name: string;
  city: string | null;
  category: string | null;
  address: string | null;
  hours: string | null;
  parking?: string | null;
  access?: string | null;
  play?: { playground?: string; sandbox?: string } | null;
}

function parkingText(parking: string | null | undefined, access: string | null | undefined): string | null {
  if (parking === "no") return "なし";
  if (parking !== "yes") return null;
  return /^駐車場(\d+台(?:（有料）)?)$/.exec(access ?? "")?.[1] ?? "あり";
}

export function placeDescription(facts: PlaceFacts): string {
  const kind = facts.category ?? "施設";
  const parking = parkingText(facts.parking, facts.access);
  const play = [facts.play?.playground === "yes" ? "遊具" : null, facts.play?.sandbox === "yes" ? "砂場" : null].filter(Boolean);
  const parts = [
    facts.address ? `住所：${facts.address}` : null,
    play.length ? `遊び場：${play.join("、")}` : null,
    parking ? `駐車場：${parking}` : null,
    facts.hours ? `利用時間：${facts.hours}` : null,
  ].filter(Boolean);
  const lead = `${facts.city ?? "つくば周辺"}の${kind}「${facts.name}」の情報。`;
  return `${lead}${parts.join("。")}${parts.length ? "。" : ""}`.slice(0, 160);
}

export function regionMetadata(
  path: string,
  heading: string,
  description: string,
  indexable: boolean,
  params: RawParams = {},
): Metadata {
  const page = pageNumber(params);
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
