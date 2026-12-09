import type {
  AdminNavItem,
  AmenityAvailability,
  Article,
  Author,
  EventStatus,
  EventSummary,
  FilterGroup,
  MenuItem,
  PlaceSummary,
  ReviewItem,
  Revision,
  Source,
  TabItem,
  TocItem,
} from "../components";
import { PLACE_AMENITIES } from "../components";
import { withBase } from "../routes";

export const authors = {
  withAvatar: { name: "山田 ことり", avatar: withBase("/samples/avatar-1.svg") },
  withLink: { name: "佐藤 みなと", avatar: withBase("/samples/avatar-2.svg"), href: "#group-avatar" },
  initialOnly: { name: "鈴木 はるか" },
} satisfies Record<string, Author>;

export const PUBLISHED_AT = "2026-11-28T09:00:00+09:00";

export const baseArticle: Article = {
  id: "sample-1",
  title: "朝の30分で文章を書く習慣を続けるためにやめた3つのこと",
  excerpt:
    "毎朝書くと決めてから半年。続けるために足したことより、やめたことのほうが効いていました。道具、時間、そして完璧主義の話です。",
  href: "/n/sample-1",
  thumbnail: withBase("/samples/cover-1.svg"),
  author: authors.withAvatar,
  publishedAt: PUBLISHED_AT,
  likes: 128,
};

export const articles = {
  base: baseArticle,
  noThumbnail: { ...baseArticle, id: "sample-2", thumbnail: undefined },
  paid: { ...baseArticle, id: "sample-3", price: 300, thumbnail: withBase("/samples/cover-2.svg") },
  longTitle: {
    ...baseArticle,
    id: "sample-4",
    thumbnail: withBase("/samples/cover-3.svg"),
    title:
      "週末だけの家庭菜園を3年続けてわかった、狭いベランダでもハーブとミニトマトを毎年きちんと収穫するための土と水と日当たりの話",
  },
  noExcerpt: { ...baseArticle, id: "sample-5", excerpt: undefined },
} satisfies Record<string, Article>;

export const feedTabs: TabItem[] = [
  { id: "recommended", label: "おすすめ" },
  { id: "following", label: "フォロー中" },
  { id: "popular", label: "人気" },
  { id: "latest", label: "新着" },
];

export const feedTabsWithCounts: TabItem[] = [
  { id: "articles", label: "記事", count: 42 },
  { id: "magazines", label: "マガジン", count: 3 },
  { id: "likes", label: "いいね", count: 318 },
];

export const feedTabsWithPanels: TabItem[] = [
  { id: "about", label: "紹介", content: "週末の家庭菜園と、朝の文章習慣について書いています。" },
  { id: "links", label: "リンク", content: "連絡はプロフィールのフォームからお願いします。" },
];

export const manyTabs: TabItem[] = [
  "すべて",
  "エッセイ",
  "料理",
  "旅行",
  "読書",
  "テクノロジー",
  "デザイン",
  "子育て",
  "仕事",
  "音楽",
].map((label, i) => ({ id: `topic-${i}`, label }));

export const longDialogText = Array.from(
  { length: 12 },
  (_, i) => `${i + 1}. 引用するときは出典を明記し、本文の主従関係が保たれる範囲にとどめてください。`,
);

export function articleMenuItems(icons: {
  link: MenuItem["icon"];
  bookmark: MenuItem["icon"];
  open: MenuItem["icon"];
  flag: MenuItem["icon"];
  trash: MenuItem["icon"];
}): MenuItem[] {
  return [
    { id: "copy", label: "リンクをコピー", icon: icons.link },
    { id: "save", label: "保存する", icon: icons.bookmark },
    { id: "open", label: "記事を開く", icon: icons.open, href: "/n/sample-1" },
    { id: "report", label: "報告する", icon: icons.flag, disabled: true },
    { id: "delete", label: "削除する", icon: icons.trash, danger: true },
  ];
}

export const articleHeading = {
  title: "小さなベランダで一年中ハーブを育てるための記録",
  lead: "日当たりの悪い北向きのベランダでも、鉢と土の選び方を変えるだけで収穫は続けられた。一年分の失敗と工夫をまとめる。",
  cover: withBase("/samples/cover-plain.svg"),
};

export const tocItems: TocItem[] = [
  { id: "h-intro", label: "はじめに", level: 2 },
  { id: "h-place", label: "置き場所を決める", level: 2 },
  { id: "h-light", label: "日当たりを測る", level: 3 },
  { id: "h-wind", label: "風よけを作る", level: 3 },
  { id: "h-soil", label: "土と鉢", level: 2 },
  { id: "h-soil-mix", label: "配合の割合", level: 3 },
  { id: "h-pot", label: "鉢の大きさ", level: 3 },
  { id: "h-water", label: "水やりの頻度", level: 2 },
  { id: "h-winter", label: "冬越し", level: 2 },
  { id: "h-winter-cover", label: "覆いのかけ方", level: 3 },
  { id: "h-harvest", label: "収穫の記録", level: 2 },
  { id: "h-end", label: "おわりに", level: 2 },
];

export const codeSample = `const plants = ["バジル", "ミント", "ローズマリー"];

for (const plant of plants) {
  console.log(\`\${plant}に水をやる\`);
}
`;

export const longLineCode =
  'curl -s "https://example.com/api/v1/garden/plants?location=balcony&season=winter&include=watering_schedule,soil_mix"';

export const linkSamples = {
  base: {
    href: "https://example.com/guides/balcony-herbs",
    title: "ベランダで育てやすいハーブの選び方",
    description: "日照時間の短い場所でも育つ品種と、季節ごとの手入れをまとめた案内。",
  },
  longTitle: {
    href: "https://www.example.org/archive/2026/11/very-long-article",
    title:
      "北向きのベランダで一年を通してハーブと葉物野菜を育て続けるために見直した、土の配合と水やりの頻度と冬の覆いのかけ方",
    description: "長い題名が2行で切れることを確かめるための見本。",
  },
  thumbnail: withBase("/samples/link-thumb.svg"),
};

export const profile = {
  author: { name: "山田 ことり", avatar: withBase("/samples/avatar-1.svg"), href: "#group-author-profile" },
  bio: "週末の家庭菜園と、朝の文章習慣について書いています。ベランダは北向き、鉢は12個。",
  followers: 1280,
};

export const breadcrumbs = {
  short: [{ label: "ホーム", href: "/" }, { label: "記事" }],
  deep: [
    { label: "ホーム", href: "/" },
    { label: "暮らし", href: "/c/life" },
    { label: "家庭菜園", href: "/c/life/garden" },
    { label: "ベランダで一年中ハーブを育てる" },
  ],
};

export const LOCAL_NOW = "2026-12-09T12:00:00+09:00";

const baseEvent: EventSummary = {
  id: "ev-1",
  title: "冬の星空観察会 〜ふたご座流星群を見よう〜",
  href: "/events/ev-1",
  schedule: { kind: "timed", start: "2026-12-12T18:00:00+09:00", end: "2026-12-12T20:00:00+09:00" },
  venue: "みなみ市民天文台",
  municipality: "浜松市",
  category: "自然・科学",
  fee: { kind: "paid", amount: 500, note: "中学生以下無料" },
  audiences: ["小学生以上", "親子"],
  status: "scheduled",
};

export const events = {
  base: baseEvent,
  ongoing: { ...baseEvent, schedule: { kind: "period", start: "2026-12-01", end: "2026-12-25" } },
  ended: { ...baseEvent, schedule: { kind: "allDay", date: "2026-12-06" } },
  cancelled: { ...baseEvent, status: "cancelled" },
  rescheduled: { ...baseEvent, status: "rescheduled" },
  unknown: { ...baseEvent, schedule: null },
  allDay: { ...baseEvent, schedule: { kind: "allDay", date: "2026-12-13" } },
  period: { ...baseEvent, schedule: { kind: "period", start: "2026-12-26", end: "2027-01-05" } },
  free: { ...baseEvent, fee: { kind: "free" } },
  paidUnknown: { ...baseEvent, fee: { kind: "paid", amount: null } },
  feeUnknown: { ...baseEvent, fee: null },
  sparse: {
    ...baseEvent,
    schedule: null,
    venue: null,
    municipality: null,
    category: null,
    fee: null,
    audiences: [],
  },
  longTitle: {
    ...baseEvent,
    title: "市制20周年記念 みんなでつくる冬のまちなかマルシェとクリスマスイルミネーション点灯式、ならびに地元高校吹奏楽部のミニコンサート",
  },
} satisfies Record<string, EventSummary>;

export const eventByStatus: Record<EventStatus, EventSummary> = {
  upcoming: events.base,
  ongoing: events.ongoing,
  ended: events.ended,
  cancelled: events.cancelled,
  rescheduled: events.rescheduled,
  unknown: events.unknown,
};

const workspace: PlaceSummary = {
  id: "pl-1",
  name: "まちなかコワーキング いとま",
  href: "/places/pl-1",
  category: "作業場所",
  municipality: "浜松市",
  area: "中央区",
  address: "静岡県浜松市中央区鍛冶町100-1 いとまビル3階",
  hoursSummary: "平日 9:00〜21:00、土日祝 10:00〜18:00",
  feeSummary: "1時間 300円、1日 1,200円",
  amenities: [
    { key: "wifi", value: "yes" },
    { key: "power", value: "yes" },
    { key: "parking", value: "no" },
    { key: "food", value: "yes" },
    { key: "privateRoom", value: "unknown" },
    { key: "free", value: "no" },
  ],
};

export function allAmenities(value: AmenityAvailability) {
  return PLACE_AMENITIES.map((key) => ({ key, value }));
}

export const places = {
  workspace,
  facility: {
    id: "pl-2",
    name: "南部生涯学習センター",
    href: "/places/pl-2",
    category: "公共施設",
    municipality: "浜松市",
    area: "南区",
    address: "静岡県浜松市南区江之島町600",
    hoursSummary: "9:00〜22:00（第3月曜休館）",
    feeSummary: "会議室は有料（1時間 400円〜）",
    amenities: [
      { key: "wifi", value: "yes" },
      { key: "parking", value: "yes" },
      { key: "food", value: "no" },
    ],
  },
  park: {
    id: "pl-3",
    name: "中田島砂丘",
    href: "/places/pl-3",
    category: "公園・スポット",
    municipality: "浜松市",
    area: "南区",
    address: "静岡県浜松市南区中田島町",
    hoursSummary: "終日開放",
    feeSummary: "無料",
    amenities: [
      { key: "parking", value: "yes" },
      { key: "free", value: "yes" },
      { key: "food", value: "unknown" },
    ],
  },
  sparse: {
    id: "pl-4",
    name: "名称だけが分かっている場所",
    href: "/places/pl-4",
    category: null,
    municipality: null,
    area: null,
    address: null,
    hoursSummary: null,
    feeSummary: null,
    amenities: [{ key: "wifi", value: null }],
  },
} satisfies Record<string, PlaceSummary>;

export const entityHeaders = {
  event: {
    breadcrumbs: [
      { label: "ホーム", href: "/" },
      { label: "イベント", href: "/events" },
      { label: "浜松市", href: "/events?city=hamamatsu" },
      { label: baseEvent.title },
    ],
    category: baseEvent.category,
    title: baseEvent.title,
    municipality: baseEvent.municipality,
    summary: "ふたご座流星群が見ごろを迎える夜に、天文台の望遠鏡で冬の星座と流星を観察します。雨天・曇天時は館内でプラネタリウムの解説を行います。",
    officialUrl: "https://example.com/events/star",
    reservationUrl: "https://example.com/events/star/apply",
  },
  place: {
    breadcrumbs: [
      { label: "ホーム", href: "/" },
      { label: "作業場所", href: "/places?category=workspace" },
      { label: workspace.name },
    ],
    category: workspace.category,
    title: workspace.name,
    municipality: workspace.municipality,
    summary: "駅から徒歩5分のコワーキングスペース。一時利用は予約なしで使えます。",
    officialUrl: "https://example.com/itoma",
    reservationUrl: null,
  },
};

export const attribution = {
  sources: [
    {
      name: "浜松市オープンデータ（イベント情報）",
      url: "https://example.com/opendata/events.csv",
      retrievedAt: "2026-12-01T03:00:00+09:00",
      license: "CC BY 4.0",
      licenseUrl: "https://creativecommons.org/licenses/by/4.0/deed.ja",
    },
    {
      name: "OpenStreetMap",
      url: "https://www.openstreetmap.org/",
      retrievedAt: "2026-11-20T03:00:00+09:00",
      license: "© OpenStreetMap contributors",
      licenseUrl: "https://www.openstreetmap.org/copyright",
    },
    { name: "主催者への電話での確認", url: null, retrievedAt: null, license: null },
  ] satisfies Source[],
  checkedAt: {
    fresh: "2026-12-01T10:00:00+09:00",
    stale: "2026-06-01T10:00:00+09:00",
    unknown: null,
  },
};

export const filterGroups: FilterGroup[] = [
  {
    type: "datePreset",
    name: "date",
    label: "日にち",
    anyLabel: "いつでも",
    options: [
      { value: "today", label: "今日" },
      { value: "weekend", label: "今週末" },
      { value: "month", label: "今月" },
    ],
  },
  {
    type: "checkbox",
    name: "category",
    label: "カテゴリ",
    options: [
      { value: "nature", label: "自然・科学", count: 12 },
      { value: "music", label: "音楽", count: 8 },
      { value: "food", label: "食・マルシェ", count: 15 },
      { value: "sports", label: "スポーツ", count: 4 },
    ],
  },
  {
    type: "radio",
    name: "fee",
    label: "料金",
    options: [
      { value: "free", label: "無料" },
      { value: "paid", label: "有料" },
    ],
  },
];

export const filterValues = { date: "weekend", category: ["nature", "food"], fee: "free" };

export const sortOptions = [
  { value: "date", label: "開催日が近い順" },
  { value: "new", label: "新着順" },
  { value: "popular", label: "人気順" },
];

export const adminNavItems: AdminNavItem[] = [
  { id: "review", label: "確認待ち", href: "/settings/review", count: 42 },
  { id: "events", label: "イベント", href: "/settings/events", count: 1280 },
  { id: "places", label: "施設・スポット", href: "/settings/places" },
  { id: "imports", label: "取り込み", href: "/settings/imports", count: 3 },
  { id: "history", label: "変更の履歴", href: "/settings/history" },
  { id: "settings", label: "設定", href: "/settings/preferences" },
];

export interface AdminPlaceRow {
  id: string;
  name: string;
  category: string;
  municipality: string;
  status: string;
  updatedAt: string;
}

export const adminPlaceRows: AdminPlaceRow[] = [
  { id: "pl-1", name: "まちなかコワーキング いとま", category: "作業場所", municipality: "浜松市", status: "公開中", updatedAt: "2026/12/8" },
  { id: "pl-2", name: "南部生涯学習センター", category: "公共施設", municipality: "浜松市", status: "確認待ち", updatedAt: "2026/12/7" },
  { id: "pl-3", name: "中田島砂丘", category: "公園・スポット", municipality: "浜松市", status: "公開中", updatedAt: "2026/11/30" },
];

const reviewBase: ReviewItem = {
  key: "title",
  label: "名称",
  current: "冬の星空観察会",
  incoming: "冬の星空観察会",
  source: "opendata",
  evidence: "冬の星空観察会を開催します。",
  evidenceUrl: "https://example.com/events/star",
  evidenceFound: true,
};

export const reviewSamples = {
  same: reviewBase,
  changed: { ...reviewBase, key: "date", label: "開催日", current: "2026/12/12(土) 18:00〜20:00", incoming: "2026/12/13(日) 18:00〜20:00", source: "ai", evidence: "観察会は12月13日（日）の18時から20時まで行います。" },
  evidenceMissing: { ...reviewBase, key: "fee", label: "料金", current: "有料 ￥500", incoming: "無料", source: "ai", evidence: "参加費は無料です。", evidenceFound: false },
  requiredEmpty: { ...reviewBase, key: "venue", label: "会場", current: "みなみ市民天文台", incoming: null, source: "auto", required: true, evidence: null },
  longEvidence: {
    ...reviewBase,
    key: "summary",
    label: "概要",
    current: "ふたご座流星群を望遠鏡で観察します。",
    incoming: "ふたご座流星群が見ごろを迎える夜に、天文台の望遠鏡で冬の星座と流星を観察します。",
    source: "ai",
    evidence:
      "12月のふたご座流星群にあわせて、冬の星空観察会を開きます。天文台の口径60cmの望遠鏡で冬の星座を案内したあと、屋上で流星を観察します。雨天・曇天のときは館内でプラネタリウムの解説を行います。防寒具をお持ちください。",
  },
} satisfies Record<string, ReviewItem>;

export const revisionSamples: Revision[] = [
  {
    id: "rv-1",
    at: "2026-11-20T03:00:00+09:00",
    actor: "opendata",
    reason: "みなみ市オープンデータの定期取り込み",
    changes: [
      { field: "名称", before: null, after: "冬の星空観察会" },
      { field: "開催日", before: null, after: "2026/12/12" },
    ],
  },
  {
    id: "rv-2",
    at: "2026-12-05T03:00:00+09:00",
    actor: "ai",
    reason: "公式サイトの告知文から抽出",
    changes: [{ field: "料金", before: "有料 ￥500", after: "無料" }],
  },
  {
    id: "rv-3",
    at: "2026-12-05T03:01:00+09:00",
    actor: "auto",
    reason: "住所から市町村を補完",
    changes: [{ field: "市町村", before: null, after: "みなみ市" }],
  },
  {
    id: "rv-4",
    at: "2026-12-08T15:30:00+09:00",
    actor: "human",
    actorName: "佐藤",
    reason: "公式サイトで確認し、料金をもとに戻して確定",
    changes: [{ field: "料金", before: "無料", after: "有料 ￥500" }],
  },
  {
    id: "rv-5",
    at: "2026-12-08T15:31:00+09:00",
    actor: "system",
    reason: "公開",
    changes: [],
  },
];
