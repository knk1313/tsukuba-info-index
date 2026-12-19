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
  description: string;
}

export interface LandingOptions {
  subject: string | null;
  categories: readonly { slug: string; name: string }[];
  weekend: boolean;
}

export function listLanding(params: RawParams, { subject, categories, weekend }: LandingOptions): ListLanding | null {
  const given = conditions(params);
  if (given.length !== 1 || given[0][1].length !== 1) return null;
  const [name, [value]] = given[0];
  if (name === "date" && value === "weekend" && weekend && subject) {
    return {
      query: "date=weekend",
      heading: `今週末の${subject}を探す`,
      title: `つくば周辺の今週末の${subject}`,
      description: `つくば市と周辺の市町村で今週末に開かれる${subject}を、市町村、種類、料金で探せます。出典と最終確認日時つきです。`,
    };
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
      description: `つくば市と周辺の市町村で開かれる${phrase}を、開催日、市町村、料金で探せます。出典と最終確認日時つきです。`,
    };
  }
  return {
    query,
    heading: `${category.name}を探す`,
    title: `つくば周辺の${category.name}`,
    description: `つくば市と周辺の市町村の${category.name}を、市町村や設備で探せます。出典と最終確認日時つきです。`,
  };
}

export interface ListLandingState {
  landing: ListLanding | null;
  empty: boolean;
}

export function listMetadata(
  path: string,
  params: RawParams,
  heading: string,
  description: string,
  { landing, empty }: ListLandingState = { landing: null, empty: false },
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
  const text = landing ? landing.description : description;
  return {
    title: fullTitle,
    description: text,
    alternates: { canonical },
    robots: filtered || (landing && empty) ? { index: false, follow: true } : undefined,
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
}

export function placeDescription(facts: PlaceFacts): string {
  const kind = facts.category ?? "施設";
  const parts = [facts.address ? `住所：${facts.address}` : null, facts.hours ? `利用時間：${facts.hours}` : null].filter(
    Boolean,
  );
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
