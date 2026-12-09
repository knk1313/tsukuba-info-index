import type { Article, Author, MenuItem, TabItem, TocItem } from "../components";

export const authors = {
  withAvatar: { name: "山田 ことり", avatar: "/samples/avatar-1.svg" },
  withLink: { name: "佐藤 みなと", avatar: "/samples/avatar-2.svg", href: "#group-avatar" },
  initialOnly: { name: "鈴木 はるか" },
} satisfies Record<string, Author>;

export const PUBLISHED_AT = "2026-11-28T09:00:00+09:00";

export const baseArticle: Article = {
  id: "sample-1",
  title: "朝の30分で文章を書く習慣を続けるためにやめた3つのこと",
  excerpt:
    "毎朝書くと決めてから半年。続けるために足したことより、やめたことのほうが効いていました。道具、時間、そして完璧主義の話です。",
  href: "/n/sample-1",
  thumbnail: "/samples/cover-1.svg",
  author: authors.withAvatar,
  publishedAt: PUBLISHED_AT,
  likes: 128,
};

export const articles = {
  base: baseArticle,
  noThumbnail: { ...baseArticle, id: "sample-2", thumbnail: undefined },
  paid: { ...baseArticle, id: "sample-3", price: 300, thumbnail: "/samples/cover-2.svg" },
  longTitle: {
    ...baseArticle,
    id: "sample-4",
    thumbnail: "/samples/cover-3.svg",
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
  cover: "/samples/cover-plain.svg",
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
  thumbnail: "/samples/link-thumb.svg",
};

export const profile = {
  author: { name: "山田 ことり", avatar: "/samples/avatar-1.svg", href: "#group-author-profile" },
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
