import type { Metadata } from "next";
import { OG_IMAGE, SITE_NAME } from "./config";
import type { RawParams } from "../search/params";

function hasNonPageConditions(params: RawParams): boolean {
  return Object.entries(params).some(
    ([name, value]) => name !== "page" && value !== undefined && (typeof value === "string" ? value !== "" : value.length > 0),
  );
}

function pageNumber(params: RawParams): number {
  const raw = params.page;
  const value = Number(typeof raw === "string" ? raw : raw?.[0]);
  return Number.isInteger(value) && value > 1 ? value : 1;
}

export function title(text: string): string {
  return `${text} | ${SITE_NAME}`;
}

export function listMetadata(path: string, params: RawParams, heading: string, description: string): Metadata {
  const page = pageNumber(params);
  const filtered = hasNonPageConditions(params);
  const canonical = filtered || page === 1 ? path : `${path}?page=${page}`;
  const fullTitle = title(page > 1 && !filtered ? `${heading}（${page}ページ目）` : heading);
  return {
    title: fullTitle,
    description,
    alternates: { canonical },
    robots: filtered ? { index: false, follow: true } : undefined,
    openGraph: { title: fullTitle, description, url: canonical, siteName: SITE_NAME, locale: "ja_JP", type: "website", images: [OG_IMAGE] },
    twitter: { card: "summary_large_image", title: fullTitle, description, images: [OG_IMAGE.url] },
  };
}

export function detailMetadata(path: string, heading: string, description: string, archived: boolean): Metadata {
  const fullTitle = title(heading);
  return {
    title: fullTitle,
    description,
    alternates: { canonical: path },
    robots: archived ? { index: false, follow: true } : undefined,
    openGraph: { title: fullTitle, description, url: path, siteName: SITE_NAME, locale: "ja_JP", type: "article", images: [OG_IMAGE] },
    twitter: { card: "summary_large_image", title: fullTitle, description, images: [OG_IMAGE.url] },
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
