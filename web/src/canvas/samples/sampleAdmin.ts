import {
  isHttpUrl,
  reviewFlags,
  type AmenityAvailability,
  type Article,
  type Provenance,
  type ReviewItem,
  type Revision,
  type SortDirection,
} from "../../components";
import { sampleArticles } from "./sampleArticles";

export const ADMIN_AUTHORS = [
  { value: "kotori", label: "山田 ことり" },
  { value: "minato", label: "佐藤 みなと" },
];

export function authorValue(article: Article): string {
  return ADMIN_AUTHORS.find((a) => a.label === article.author.name)?.value ?? "";
}

export type ArticleSetting = "comments" | "recommend";

export const ARTICLE_SETTING_FIELDS: ReadonlyArray<{
  key: ArticleSetting;
  label: string;
  labels: Record<AmenityAvailability, string>;
  description: string;
}> = [
  {
    key: "comments",
    label: "コメント",
    labels: { yes: "受け付ける", no: "受け付けない", unknown: "サイトの既定に従う" },
    description: "サイトの既定は「受け付ける」です。",
  },
  {
    key: "recommend",
    label: "おすすめに載せる",
    labels: { yes: "載せる", no: "載せない", unknown: "編集部に任せる" },
    description: "ホーム画面の「おすすめ」のタブに載せるかどうかです。",
  },
];

export interface ArticleAdmin {
  id: string;
  tags: string;
  canonicalUrl: string | null;
  sources: Partial<Record<"title" | "excerpt" | "tags" | "canonicalUrl", Provenance>>;
  settings: Record<ArticleSetting, AmenityAvailability | null>;
}

export const articleAdmin: Record<string, ArticleAdmin> = {
  a1: {
    id: "a1",
    tags: "エッセイ、習慣、文章",
    canonicalUrl: null,
    sources: { title: "human", excerpt: "human", tags: "human" },
    settings: { comments: "yes", recommend: "yes" },
  },
  a2: {
    id: "a2",
    tags: "旅行、地方",
    canonicalUrl: "https://example.com/minato/week-in-the-hills",
    sources: { title: "human", excerpt: "ai", tags: "ai", canonicalUrl: "human" },
    settings: { comments: "no", recommend: "unknown" },
  },
  a3: {
    id: "a3",
    tags: "家庭菜園",
    canonicalUrl: null,
    sources: { title: "human", excerpt: "ai", tags: "auto" },
    settings: { comments: null, recommend: null },
  },
};

export interface ReviewEntry {
  id: string;
  articleId: string;
  kind: string;
  source: Provenance;
  importedAt: string;
  items: ReviewItem[];
}

export const reviewEntries: ReviewEntry[] = [
  {
    id: "rv-a1",
    articleId: "a1",
    kind: "AIの校正の提案",
    source: "ai",
    importedAt: "2026-12-08T22:10:00+09:00",
    items: [
      {
        key: "title",
        label: "タイトル",
        current: "朝の30分で文章を書く習慣を続けるためにやめた3つのこと",
        incoming: "朝の30分で文章を書く習慣を続けるために、やめた3つのこと",
        source: "ai",
        evidence: "長い題を読点で区切ると、どこで切れるかが分かりやすくなります。",
        evidenceFound: null,
        required: true,
      },
      {
        key: "excerpt",
        label: "抜粋",
        current: "毎朝書くと決めてから半年。続けるために足したことより、やめたことのほうが効いていました。",
        incoming: "毎朝書くと決めてから半年。続けるために足したことより、やめたことのほうが効いていました。",
        source: "human",
        evidenceFound: null,
      },
      {
        key: "tags",
        label: "タグ",
        current: "エッセイ、習慣、文章",
        incoming: "エッセイ、習慣、文章、朝活",
        source: "ai",
        evidence: "目覚ましの6:30から30分を書く時間にしました。",
        evidenceFound: true,
      },
    ],
  },
  {
    id: "rv-a2",
    articleId: "a2",
    kind: "AIが書いた抜粋",
    source: "ai",
    importedAt: "2026-12-07T09:30:00+09:00",
    items: [
      {
        key: "excerpt",
        label: "抜粋",
        current: "朝は霧、昼は畑、夜は図書館。小さな町の時間の流れ方について。",
        incoming: "朝は霧、昼は畑、夜は温泉。山あいの小さな町で一週間を過ごし、時間の流れ方の違いを書きとめた記録。",
        source: "ai",
        evidence: "夜は温泉で体を温めてから眠りました。",
        evidenceFound: false,
        required: true,
      },
    ],
  },
  {
    id: "rv-a2-link",
    articleId: "a2",
    kind: "リンクカードの自動取得",
    source: "auto",
    importedAt: "2026-12-06T03:00:00+09:00",
    items: [
      {
        key: "linkTitle",
        label: "リンク先の題",
        current: null,
        incoming: "外部リンクのカードの見本",
        source: "auto",
        evidence: "<title>外部リンクのカードの見本</title>",
        evidenceUrl: "https://example.com/",
        evidenceFound: true,
      },
      {
        key: "linkDescription",
        label: "リンク先の説明",
        current: null,
        incoming: "example.com は説明用に予約されたドメインです。",
        source: "auto",
        evidence: '<meta name="description" content="example.com は説明用に予約されたドメインです。">',
        evidenceUrl: "https://example.com/",
        evidenceFound: true,
      },
    ],
  },
  {
    id: "rv-a3",
    articleId: "a3",
    kind: "カバー画像の代替テキスト",
    source: "ai",
    importedAt: "2026-12-05T18:45:00+09:00",
    items: [
      {
        key: "coverAlt",
        label: "カバー画像の代替テキスト",
        current: null,
        incoming: null,
        source: "ai",
        evidence: null,
        required: true,
      },
    ],
  },
];

export const articleRevisions: Record<string, Revision[]> = {
  a1: [
    { id: "a1-1", at: "2026-11-27T21:40:00+09:00", actor: "human", actorName: "山田 ことり", reason: "下書きを作成", changes: [{ field: "タイトル", before: null, after: "朝の30分で文章を書く習慣を続けるためにやめた3つのこと" }] },
    { id: "a1-2", at: "2026-11-28T09:00:00+09:00", actor: "system", reason: "予約していた時刻に公開", changes: [] },
    { id: "a1-3", at: "2026-12-08T22:10:00+09:00", actor: "ai", reason: "校正の提案（確認待ち）", changes: [{ field: "タグ", before: "エッセイ、習慣、文章", after: "エッセイ、習慣、文章、朝活" }] },
  ],
  a2: [
    { id: "a2-1", at: "2026-11-19T18:00:00+09:00", actor: "human", actorName: "佐藤 みなと", reason: "下書きを作成し、有料（￥300）に設定", changes: [{ field: "価格", before: null, after: "￥300" }] },
    { id: "a2-2", at: "2026-11-20T09:00:00+09:00", actor: "system", reason: "予約していた時刻に公開", changes: [] },
    { id: "a2-3", at: "2026-12-06T03:00:00+09:00", actor: "auto", reason: "本文のリンクからカードの情報を取得（確認待ち）", changes: [{ field: "リンク先の題", before: null, after: "外部リンクのカードの見本" }] },
    { id: "a2-4", at: "2026-12-07T09:30:00+09:00", actor: "ai", reason: "抜粋を作成（確認待ち）", changes: [{ field: "抜粋", before: "朝は霧、昼は畑、夜は図書館。小さな町の時間の流れ方について。", after: "朝は霧、昼は畑、夜は温泉。山あいの小さな町で一週間を過ごし、時間の流れ方の違いを書きとめた記録。" }] },
  ],
  a3: [
    { id: "a3-1", at: "2026-11-11T20:15:00+09:00", actor: "human", actorName: "山田 ことり", reason: "下書きを作成", changes: [{ field: "タイトル", before: null, after: "ベランダ菜園、冬越しの準備" }] },
    { id: "a3-2", at: "2026-11-11T20:16:00+09:00", actor: "ai", reason: "抜粋を作成し、書き手が承認", changes: [{ field: "抜粋", before: null, after: "寒くなる前にやっておくと春が楽になる、土と鉢の手入れ。" }] },
    { id: "a3-3", at: "2026-11-12T09:00:00+09:00", actor: "system", reason: "予約していた時刻に公開", changes: [] },
  ],
};

export function findAdminArticle(id: string): { article: Article; admin: ArticleAdmin } | undefined {
  const article = sampleArticles.find((a) => a.id === id);
  const admin = articleAdmin[id];
  return article && admin ? { article, admin } : undefined;
}

export function findReviewEntry(id: string): ReviewEntry | undefined {
  return reviewEntries.find((e) => e.id === id);
}

export function articleTitle(id: string): string {
  return sampleArticles.find((a) => a.id === id)?.title ?? id;
}

export function attentionCount(entry: ReviewEntry): number {
  return entry.items.filter((item) => reviewFlags(item).some((flag) => flag !== "changed")).length;
}

export function pendingCount(articleId: string): number {
  return reviewEntries.filter((e) => e.articleId === articleId).length;
}

export function readSort<K extends string>(
  params: URLSearchParams,
  keys: readonly K[],
  fallback: { key: K; direction: SortDirection },
): { key: K; direction: SortDirection } {
  const key = params.get("sort");
  const dir = params.get("dir");
  return {
    key: keys.includes(key as K) ? (key as K) : fallback.key,
    direction: dir === "asc" || dir === "desc" ? dir : fallback.direction,
  };
}

function ordered<T>(rows: readonly T[], value: (row: T) => string | number, direction: SortDirection): T[] {
  return [...rows].sort((a, b) => {
    const va = value(a);
    const vb = value(b);
    const order = typeof va === "number" && typeof vb === "number" ? va - vb : String(va).localeCompare(String(vb), "ja");
    return direction === "asc" ? order : -order;
  });
}

export const ARTICLE_SORT_KEYS = ["title", "publishedAt", "likes"] as const;

export function sortedArticles(params: URLSearchParams) {
  const sort = readSort(params, ARTICLE_SORT_KEYS, { key: "publishedAt", direction: "desc" });
  const value = (a: Article) => (sort.key === "likes" ? a.likes : sort.key === "title" ? a.title : a.publishedAt);
  return { rows: ordered(sampleArticles, value, sort.direction), sort };
}

export const REVIEW_SORT_KEYS = ["importedAt", "article", "attention"] as const;

export function sortedReviewEntries(params: URLSearchParams) {
  const sort = readSort(params, REVIEW_SORT_KEYS, { key: "importedAt", direction: "desc" });
  const value = (e: ReviewEntry) =>
    sort.key === "article" ? articleTitle(e.articleId) : sort.key === "attention" ? attentionCount(e) : e.importedAt;
  return { rows: ordered(reviewEntries, value, sort.direction), sort };
}

export interface ArticleFormResult {
  submitted: boolean;
  values: { title: string; excerpt: string; author: string; publishedAt: string; price: string; tags: string; canonicalUrl: string };
  settings: Record<ArticleSetting, AmenityAvailability | null>;
  errors: Partial<Record<"title" | "price" | "canonicalUrl", string>>;
}

const AVAILABILITY = new Set<string>(["yes", "no", "unknown"]);

export function readArticleForm(article: Article, admin: ArticleAdmin, params: URLSearchParams): ArticleFormResult {
  const submitted = params.get("saved") === "1";
  const field = (name: keyof ArticleFormResult["values"], fallback: string) => (submitted ? (params.get(name) ?? "").trim() : fallback);
  const values = {
    title: field("title", article.title),
    excerpt: field("excerpt", article.excerpt ?? ""),
    author: field("author", authorValue(article)),
    publishedAt: field("publishedAt", article.publishedAt),
    price: field("price", article.price === undefined ? "" : String(article.price)),
    tags: field("tags", admin.tags),
    canonicalUrl: field("canonicalUrl", admin.canonicalUrl ?? ""),
  };
  const settings = Object.fromEntries(
    ARTICLE_SETTING_FIELDS.map(({ key }) => {
      if (!submitted) return [key, admin.settings[key]];
      const value = params.get(key);
      return [key, value && AVAILABILITY.has(value) ? (value as AmenityAvailability) : null];
    }),
  ) as Record<ArticleSetting, AmenityAvailability | null>;
  const errors: ArticleFormResult["errors"] = {};
  if (submitted && !values.title) errors.title = "タイトルを入力してください";
  if (submitted && values.price && !/^\d+$/.test(values.price)) errors.price = "価格は半角の数字で入力してください（無料なら空にします）";
  if (submitted && values.canonicalUrl && !isHttpUrl(values.canonicalUrl)) {
    errors.canonicalUrl = "http:// か https:// で始まるURLを入力してください";
  }
  return { submitted, values, settings, errors };
}

export const allRevisions: Array<Revision & { target: string }> = Object.entries(articleRevisions).flatMap(([id, revisions]) =>
  revisions.map((revision) => ({ ...revision, id: `${id}:${revision.id}`, target: articleTitle(id) })),
);
