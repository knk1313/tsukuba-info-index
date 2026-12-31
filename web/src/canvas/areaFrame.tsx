import type { ReactNode } from "react";
import { BloomBand, type BloomBandData } from "../area/BloomBand";
import { CardGrid } from "../area/CardGrid";
import { EmptyState } from "../area/EmptyState";
import { FactTable } from "../area/FactTable";
import { GuideItem, OfficialLink } from "../area/GuideItem";
import { HomeScene, type HarbourShapes } from "../area/HomeScene";
import { LinkGroups } from "../area/LinkGroups";
import { LinkList } from "../area/LinkList";
import { LookBand, LookTitle } from "../area/Look";
import { NotFoundContent } from "../area/NotFoundContent";
import { Notice } from "../area/Notice";
import { ResultsBar, ResultsLayout } from "../area/ResultsLayout";
import { SeasonMark } from "../area/SeasonMark";
import { SeasonScene, type MountainShapes } from "../area/SeasonScene";
import { GuideLinks, GuideNote, JumpLink, PageTitle } from "../area/PageText";
import { SeasonYear, type YearRow } from "../area/SeasonYear";
import { DetailSection, PageSection } from "../area/Sections";
import { ShortcutIcon, type ShortcutIconName } from "../area/ShortcutIcon";
import { SiteFooter } from "../area/SiteFooter";
import { SiteHeader } from "../area/SiteHeader";
import { SiteSearchField } from "../area/SiteSearchField";
import { NavMenu } from "../components/NavMenu";
import type { CanvasGroup } from "./types";
import "../area/page.css";

const slot = (label: string, render: () => ReactNode) => ({ label, render });

const group = (id: string, title: string, slots: ReturnType<typeof slot>[]): CanvasGroup => ({
  id,
  title,
  comparisons: [{ id: `${id}-examples`, title: "例", slots }],
});

const BAND: BloomBandData = {
  months: [
    { month: 3, thirds: ["上", "中", "下"] },
    { month: 4, thirds: ["上", "中", "下"] },
  ],
  count: 6,
  today: 2.5,
  rows: [
    { label: "早咲き", when: "3月上旬〜中旬", where: "中央公園", start: 0, length: 2, on: false },
    { label: "遅咲き", when: "3月下旬〜4月上旬", where: "川沿いの道", start: 2, length: 2, on: true },
  ],
};

const YEAR: YearRow[] = [
  { slug: "newyear", name: "初詣", href: "#newyear", when: "1月上旬", on: true, marks: [{ left: 0, width: 3, state: "on" }] },
  { slug: "hanabi", name: "花火", href: null, when: "8月上旬", on: false, marks: [{ left: 60, width: 2, state: "coming" }] },
];

const MOUNTAIN: MountainShapes = { mountain: "M318 226L412 201 505 155 560 126 620 130 745 163 911 150 1032 158V240H318z", ridges: "M560 126L590 154 592 226H540L556 146z" };

const HARBOUR: HarbourShapes = {
  skyline: "M770 240V178h60v-30h40v30h60v-50h40v50h62v62z",
  bridge: "M290 192H606v7H290zM384 126h6v82h-6zM494 126h6v82h-6z",
  windows: "M796 188h4v40h-4z",
  cables: "M290 190Q352 180 387 130Q450 216 497 130Q548 180 606 190",
  wheel: "M610 170a30 30 0 1 0 60 0a30 30 0 1 0-60 0",
};

const DAY = { sky: "#dcebf3", ink: "#08131a", mountain: "#95aebf", ridge: "#86a1b3" };
const NIGHT = { sky: "#2c3f66", ink: "#ffffff", mountain: "#1f2e4f", ridge: "#1a2745" };
const title = <h1 className="app__page-title">地域の催しと場所を探す</h1>;

const ICON_NAMES: ShortcutIconName[] = ["balloon", "weekend", "flower", "ume", "sakura", "tree", "mapPin", "calendar", "childHouse", "community", "book", "areaMap"];

const MENU = [
  { label: "イベント", href: "/events" },
  { label: "公共施設", href: "/facilities" },
];

export const AREA_FRAME_GROUPS: readonly CanvasGroup[] = [
  group("area-bloom-band", "BloomBand", [
    slot("今日が帯の中", () => <BloomBand band={BAND} />),
    slot("時期の外", () => <BloomBand band={{ ...BAND, today: null }} />),
  ]),
  group("area-season-year", "SeasonYear", [
    slot("注記あり", () => <SeasonYear months={[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]} today={1} rows={YEAR} notes={["開催日と例年の見ごろから。"]} />),
    slot("注記なし", () => <SeasonYear months={[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]} today={1} rows={YEAR} notes={[]} />),
  ]),
  group("area-season-scene", "SeasonScene", [
    slot("春", () => <LookTitle look={DAY} scene={<SeasonScene look={{ ...DAY, slug: "sakura" }} shapes={MOUNTAIN} />}>{title}</LookTitle>),
    slot("夏の夜", () => <LookTitle look={NIGHT} scene={<SeasonScene look={{ ...NIGHT, slug: "natsumatsuri" }} shapes={MOUNTAIN} />}>{title}</LookTitle>),
    slot("帯", () => <LookBand look={DAY} scene={<SeasonScene look={{ ...DAY, slug: "koinobori" }} shapes={MOUNTAIN} />} />),
  ]),
  group("area-home-scene", "HomeScene", [
    slot("春", () => <LookTitle look={DAY} scene={<HomeScene look={{ ...DAY, slug: "sakura" }} shapes={HARBOUR} />}>{title}</LookTitle>),
    slot("夏の夜", () => <LookTitle look={NIGHT} scene={<HomeScene look={{ ...NIGHT, slug: "natsumatsuri" }} shapes={HARBOUR} />}>{title}</LookTitle>),
  ]),
  group("area-season-mark", "SeasonMark", [
    slot("初詣", () => <SeasonMark slug="newyear" />),
    slot("花", () => <SeasonMark slug="flowers" />),
  ]),
  group("area-site-header", "SiteHeader", [
    slot("現在地あり", () => (
      <SiteHeader name="地域について">
        <NavMenu label="サイトのメニュー" items={MENU} current="/events" />
        <SiteSearchField onNavigate={() => {}} />
      </SiteHeader>
    )),
    slot("検索語あり", () => (
      <SiteHeader name="地域について">
        <SiteSearchField defaultValue="図書館" onNavigate={() => {}} />
      </SiteHeader>
    )),
  ]),
  group("area-site-footer", "SiteFooter", [
    slot("リンク1つ", () => (
      <SiteFooter>
        <a href="#top">外部送信について</a>
      </SiteFooter>
    )),
  ]),
  group("area-not-found-content", "NotFoundContent", [
    slot("ページが見つからない", () => (
      <NotFoundContent shortcuts={[{ label: "今週末のイベント", href: "#top" }]} links={[{ href: "#top", label: "公共施設" }]} />
    )),
    slot("近道なし", () => <NotFoundContent shortcuts={[]} links={[{ href: "#top", label: "イベント" }]} />),
  ]),
  group("area-shortcut-icon", "ShortcutIcon", [
    slot("すべての絵", () => (
      <div style={{ display: "flex", flexWrap: "wrap", gap: 16 }}>
        {ICON_NAMES.map((name) => (
          <ShortcutIcon key={name} name={name} />
        ))}
      </div>
    )),
    slot("1つ", () => <ShortcutIcon name="tree" />),
  ]),
  group("area-sections", "PageSection / DetailSection", [
    slot("区画", () => (
      <PageSection heading="公共施設" links={[{ label: "すべて見る", href: "#top" }]}>
        <EmptyState>まだ掲載していません。</EmptyState>
      </PageSection>
    )),
    slot("詳細の区画", () => (
      <DetailSection heading="花の名所" mark={<SeasonMark slug="flowers" />}>
        <Notice>情報が古い可能性があります。</Notice>
      </DetailSection>
    )),
  ]),
  group("area-card-grid", "CardGrid", [
    slot("2枚", () => (
      <CardGrid>
        <Notice>カード1</Notice>
        <Notice>カード2</Notice>
      </CardGrid>
    )),
    slot("0件", () => <EmptyState>条件に合うものはありません。</EmptyState>),
  ]),
  group("area-fact-table", "FactTable", [
    slot("2行", () => <FactTable facts={[{ term: "日時", value: "3月1日(月)" }, { term: "場所", value: "中央公園" }]} />),
    slot("補足つき", () => <FactTable facts={[{ term: "料金", value: <>無料<span className="app__fact-detail">材料費がかかります。</span></> }]} />),
  ]),
  group("area-link-list", "LinkList / LinkGroups", [
    slot("件数つき", () => <LinkList links={[{ href: "#top", label: "図書館", after: "（3件）" }, { href: "#top2", label: "公民館", after: "（5件）" }]} />),
    slot("見出しつき", () => <LinkGroups groups={[{ key: "a", heading: "公共施設", list: <LinkList links={[{ href: "#top", label: "図書館" }]} /> }]} />),
  ]),
  group("area-results-layout", "ResultsLayout", [
    slot("絞り込みと件数", () => (
      <ResultsLayout filter={<div>絞り込み</div>}>
        <ResultsBar summary="3件" sort={<span>並び順</span>} />
        <EmptyState>結果の場所</EmptyState>
      </ResultsLayout>
    )),
    slot("0件", () => (
      <ResultsLayout filter={<div>絞り込み</div>}>
        <ResultsBar summary="0件" sort={null} />
      </ResultsLayout>
    )),
  ]),
  group("area-page-text", "PageText", [
    slot("見出し", () => <PageTitle>公園を探す</PageTitle>),
    slot("注記とリンク", () => (
      <GuideNote>
        <JumpLink href="https://example.com/">出典の資料</JumpLink>を加工して作成。
      </GuideNote>
    )),
  ]),
  group("area-guide-item", "GuideItem", [
    slot("公式リンクつき", () => (
      <GuideItem title="春のまつり">
        <GuideLinks as="p">
          <OfficialLink to={{ name: "公式サイト", url: "https://example.com/" }} />
        </GuideLinks>
      </GuideItem>
    )),
    slot("本文だけ", () => (
      <GuideItem title="中央公園">
        <p>池の周りに並木があります。</p>
      </GuideItem>
    )),
  ]),
];
