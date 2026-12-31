import type { ReactNode } from "react";
import {
  AmenityTiles,
  ADMIN_NAV_LAYOUTS,
  ALERT_TONES,
  AdminNav,
  ARTICLE_ACTIONS_VARIANTS,
  Alert,
  ARTICLE_CARD_LAYOUTS,
  ArticleActions,
  ArticleHeader,
  AuthorProfileCard,
  Breadcrumb,
  CodeBlock,
  DATA_TABLE_LAYOUTS,
  DataTable,
  type Article,
  type DataTableColumn,
  LinkCard,
  PROSE_SIZES,
  PROVENANCES,
  ProvenanceBadge,
  ReviewComparison,
  RevisionTimeline,
  Pagination,
  AMENITY_AVAILABILITIES,
  PLACE_CARD_LAYOUTS,
  PlaceCard,
  Prose,
  RssIcon,
  TableOfContents,
  AVATAR_SIZES,
  ArticleCard,
  AuthorByline,
  Avatar,
  BUTTON_SIZES,
  BUTTON_VARIANTS,
  BYLINE_SIZES,
  BalloonIcon,
  BookIcon,
  BookmarkIcon,
  Button,
  DIALOG_PLACEMENTS,
  DIALOG_SIZES,
  EVENT_CARD_LAYOUTS,
  EVENT_STATUSES,
  EVENT_STATUS_BADGES,
  EntityHeader,
  EventCard,
  ExternalIcon,
  FILTER_PANEL_LAYOUTS,
  FORM_FIELD_TYPES,
  FormField,
  FilterPanel,
  FlagIcon,
  ICON_BUTTON_SIZES,
  ICON_BUTTON_VARIANTS,
  IconButton,
  LIKE_BUTTON_SIZES,
  LikeButton,
  LinkIcon,
  MENU_PLACEMENTS,
  Menu,
  NAV_MENU_LAYOUTS,
  NavMenu,
  PenIcon,
  SEARCH_FIELD_SIZES,
  STATUS_BADGE_TONES,
  SearchField,
  SOURCE_ATTRIBUTION_VARIANTS,
  SortSelect,
  ShareIcon,
  SourceAttribution,
  FRESHNESS_STATES,
  StatusBadge,
  TABS_VARIANTS,
  TAG_SIZES,
  TAG_VARIANTS,
  Tabs,
  TriStateField,
  ShortcutLinks,
  Tag,
  TrashIcon,
  TreeIcon,
} from "../components";
import { AREA_FRAME_GROUPS } from "./areaFrame";
import { AREA_MAP_GROUPS } from "./areaMaps";
import { AREA_SCHEDULE_GROUPS } from "./areaSchedule";
import { ADMIN_AUTHORS, ARTICLE_SETTING_FIELDS } from "./samples/sampleAdmin";
import { adminPath } from "../routes";
import { formatDate } from "../components/format";
import { ArticlePageDemo, DialogDemo, LocalDetailPageDemo, LocalListPageDemo, OpenedDisclosure, TagToggleDemo } from "./demos";
import {
  PUBLISHED_AT,
  articleHeading,
  articleMenuItems,
  breadcrumbs,
  codeSample,
  linkSamples,
  longLineCode,
  profile,
  tocItems,
  articles,
  authors,
  feedTabs,
  LOCAL_NOW,
  adminNavItems,
  adminNavItemsWithoutCount,
  navMenuItems,
  adminArticleRows,
  reviewSamples,
  revisionSamples,
  allAmenities,
  attribution,
  filterGroups,
  filterValues,
  entityHeaders,
  places,
  sortOptions,
  eventByStatus,
  events,
  feedTabsWithCounts,
  feedTabsWithPanels,
  longDialogText,
  manyTabs,
} from "./fixtures";
import type { CanvasComparison, CanvasGroup, CanvasSlot } from "./types";

function compare<T extends string>(
  id: string,
  title: string,
  prop: string,
  values: readonly T[],
  render: (value: T) => ReactNode,
  minSlotWidth?: number,
): CanvasComparison {
  return {
    id,
    title,
    prop,
    minSlotWidth,
    slots: values.map((value): CanvasSlot => ({ label: value, render: () => render(value) })),
  };
}

function examples(id: string, title: string, slots: CanvasSlot[], minSlotWidth?: number): CanvasComparison {
  return { id, title, slots, minSlotWidth };
}

const menuItems = articleMenuItems({
  link: <LinkIcon size={16} />,
  bookmark: <BookmarkIcon size={16} />,
  open: <ExternalIcon size={16} />,
  flag: <FlagIcon size={16} />,
  trash: <TrashIcon size={16} />,
});

const pageHref = (page: number) => (page === 1 ? "/events" : `/events?page=${page}`);

const articleColumns: DataTableColumn<Article>[] = [
  { key: "title", header: "タイトル", cell: (a) => a.title, sortKey: "title", width: "42%" },
  { key: "author", header: "書き手", cell: (a) => a.author.name },
  { key: "publishedAt", header: "公開日", cell: (a) => formatDate(a.publishedAt), sortKey: "publishedAt", align: "end" },
  { key: "likes", header: "いいね", cell: (a) => a.likes.toLocaleString("ja-JP"), sortKey: "likes", align: "end" },
];
const articleSortHref = (key: string, direction: "asc" | "desc") => adminPath(`?sort=${key}&dir=${direction}`);
const articleRowHref = (row: Article) => adminPath(`/articles/${row.id}`);

const firstArticle = adminArticleRows[0];
const fieldSamples = {
  text: { label: "タイトル", defaultValue: firstArticle.title },
  textarea: { label: "抜粋", defaultValue: firstArticle.excerpt ?? "" },
  select: { label: "書き手", defaultValue: "kotori" },
  date: { label: "公開日", defaultValue: firstArticle.publishedAt },
  url: { label: "元の掲載先", defaultValue: "https://example.com/minato/week-in-the-hills" },
} as const;
const commentSetting = ARTICLE_SETTING_FIELDS.find((f) => f.key === "comments")!;

const BUTTON_TEXT = "続ける";
const TAG_TEXT = "デザイン";
const LIKES = 128;
const SEARCH_LABEL = "記事を検索";
const SEARCH_PLACEHOLDER = "キーワードで検索";
const copyWithoutClipboard = () => Promise.resolve();
const copyThatFails = () => Promise.reject(new Error("clipboard unavailable"));
const proseSample = (
  <>
    <h2>見出し2</h2>
    <p>
      本文の段落。<strong>強調</strong>と<a href="#group-link-card">リンク</a>、<code>inline code</code>を含む。
    </p>
    <h3>見出し3</h3>
    <ul>
      <li>箇条書きの1つめ</li>
      <li>箇条書きの2つめ</li>
    </ul>
    <blockquote>引用の段落。</blockquote>
  </>
);

export const GROUPS: readonly CanvasGroup[] = [
  {
    id: "button",
    title: "Button",
    comparisons: [
      compare("variant", "スタイル（variant）", "variant", BUTTON_VARIANTS, (variant) => (
        <Button variant={variant}>{BUTTON_TEXT}</Button>
      )),
      compare("size", "サイズ（size）", "size", BUTTON_SIZES, (size) => <Button size={size}>{BUTTON_TEXT}</Button>),
      examples("state", "状態", [
        { label: "default", render: () => <Button>{BUTTON_TEXT}</Button> },
        { label: "disabled", render: () => <Button disabled>{BUTTON_TEXT}</Button> },
        { label: "loading", render: () => <Button loading>{BUTTON_TEXT}</Button> },
      ]),
      examples("icon", "アイコンの位置", [
        { label: "なし", render: () => <Button>{BUTTON_TEXT}</Button> },
        { label: "iconStart", render: () => <Button iconStart={<PenIcon size={16} />}>{BUTTON_TEXT}</Button> },
        { label: "iconEnd", render: () => <Button iconEnd={<PenIcon size={16} />}>{BUTTON_TEXT}</Button> },
      ]),
    ],
  },
  {
    id: "icon-button",
    title: "IconButton",
    comparisons: [
      compare("variant", "スタイル（variant）", "variant", ICON_BUTTON_VARIANTS, (variant) => (
        <IconButton variant={variant} label="シェア" icon={<ShareIcon />} />
      )),
      compare("size", "サイズ（size）", "size", ICON_BUTTON_SIZES, (size) => (
        <IconButton size={size} label="シェア" icon={<ShareIcon />} />
      )),
      examples("state", "状態", [
        { label: "default", render: () => <IconButton label="シェア" icon={<ShareIcon />} /> },
        { label: "disabled", render: () => <IconButton label="シェア" icon={<ShareIcon />} disabled /> },
      ]),
    ],
  },
  {
    id: "tag",
    title: "Tag",
    comparisons: [
      compare("variant", "スタイル（variant）", "variant", TAG_VARIANTS, (variant) => (
        <Tag label={TAG_TEXT} variant={variant} />
      )),
      compare("size", "サイズ（size）", "size", TAG_SIZES, (size) => <Tag label={TAG_TEXT} size={size} />),
      examples("element", "要素の種類", [
        { label: "表示のみ", render: () => <Tag label={TAG_TEXT} /> },
        { label: "href（記事カードへ移動）", render: () => <Tag label={TAG_TEXT} href="#group-article-card" /> },
        { label: "onClick（切り替え）", render: () => <TagToggleDemo label={TAG_TEXT} initial={false} /> },
      ]),
      examples("selected", "切り替えの状態", [
        { label: "selected=false", render: () => <TagToggleDemo label={TAG_TEXT} initial={false} /> },
        { label: "selected=true", render: () => <TagToggleDemo label={TAG_TEXT} initial /> },
      ]),
    ],
  },
  {
    id: "shortcut-links",
    title: "ShortcutLinks",
    comparisons: [
      examples("content", "中身", [
        { label: "1本", render: () => <ShortcutLinks label="近道" links={[{ label: "公園", href: "#group-place-card" }]} /> },
        {
          label: "折り返す本数",
          render: () => (
            <ShortcutLinks
              label="近道"
              links={[
                { label: "今週末の子供向けイベント", href: "#group-event-card" },
                { label: "公園", href: "#group-place-card" },
                { label: "図書館", href: "#group-entity-header" },
              ]}
            />
          ),
        },
        {
          label: "アイコンつき",
          render: () => (
            <ShortcutLinks
              label="近道"
              links={[
                { label: "今週末の子供向けイベント", href: "#group-event-card", icon: <BalloonIcon size={24} /> },
                { label: "公園", href: "#group-place-card", icon: <TreeIcon size={24} /> },
                { label: "図書館", href: "#group-entity-header", icon: <BookIcon size={24} /> },
              ]}
            />
          ),
        },
      ]),
    ],
  },
  {
    id: "avatar",
    title: "Avatar",
    comparisons: [
      compare("size", "サイズ（size）", "size", AVATAR_SIZES, (size) => (
        <Avatar size={size} name={authors.withAvatar.name} src={authors.withAvatar.avatar} />
      )),
      examples("content", "中身", [
        {
          label: "画像",
          render: () => <Avatar name={authors.withAvatar.name} src={authors.withAvatar.avatar} />,
        },
        { label: "頭文字（画像なし）", render: () => <Avatar name={authors.withAvatar.name} /> },
      ]),
    ],
  },
  {
    id: "like-button",
    title: "LikeButton",
    comparisons: [
      compare("size", "サイズ（size）", "size", LIKE_BUTTON_SIZES, (size) => <LikeButton size={size} count={LIKES} />),
      examples("state", "状態", [
        { label: "未いいね", render: () => <LikeButton count={LIKES} /> },
        { label: "いいね済み", render: () => <LikeButton count={LIKES} defaultLiked /> },
        { label: "disabled", render: () => <LikeButton count={LIKES} disabled /> },
      ]),
      examples("count", "件数の桁", [
        { label: "0", render: () => <LikeButton count={0} /> },
        { label: "128", render: () => <LikeButton count={128} /> },
        { label: "12,480", render: () => <LikeButton count={12480} /> },
      ]),
    ],
  },
  {
    id: "author-byline",
    title: "AuthorByline",
    comparisons: [
      compare(
        "size",
        "サイズ（size）",
        "size",
        BYLINE_SIZES,
        (size) => <AuthorByline size={size} author={authors.withAvatar} date={PUBLISHED_AT} />,
        240,
      ),
      examples(
        "content",
        "中身",
        [
          { label: "日付なし", render: () => <AuthorByline author={authors.withAvatar} /> },
          {
            label: "名前がリンク（Avatar へ移動）",
            render: () => <AuthorByline author={authors.withLink} date={PUBLISHED_AT} />,
          },
          { label: "画像なし", render: () => <AuthorByline author={authors.initialOnly} date={PUBLISHED_AT} /> },
          {
            label: "action あり",
            render: () => (
              <div style={{ width: "100%" }}>
                <AuthorByline
                  author={authors.withAvatar}
                  date={PUBLISHED_AT}
                  action={
                    <Button variant="secondary" size="sm">
                      フォロー
                    </Button>
                  }
                />
              </div>
            ),
          },
        ],
        240,
      ),
    ],
  },
  {
    id: "nav-menu",
    title: "NavMenu",
    comparisons: [
      compare(
        "layout",
        "レイアウト（layout、current=イベント）",
        "layout",
        NAV_MENU_LAYOUTS,
        (layout) => (
          <div className="cv-header-bar">
            <strong>Blog UI</strong>
            <NavMenu layout={layout} items={navMenuItems} current={navMenuItems[1].href} />
          </div>
        ),
        280,
      ),
      examples(
        "current",
        "今のページ（layout=inline）",
        [
          {
            label: "current=イベント",
            render: () => (
              <div className="cv-header-bar">
                <NavMenu layout="inline" items={navMenuItems} current={navMenuItems[1].href} />
              </div>
            ),
          },
          {
            label: "current なし",
            render: () => (
              <div className="cv-header-bar">
                <NavMenu layout="inline" items={navMenuItems} />
              </div>
            ),
          },
        ],
        280,
      ),
      examples(
        "open",
        "開いたパネル（layout=collapsed）",
        [
          {
            label: "current=イベント",
            render: () => (
              <OpenedDisclosure height={240}>
                <strong>Blog UI</strong>
                <NavMenu layout="collapsed" items={navMenuItems} current={navMenuItems[1].href} />
              </OpenedDisclosure>
            ),
          },
        ],
        280,
      ),
    ],
  },
  {
    id: "search-field",
    title: "SearchField",
    comparisons: [
      compare(
        "size",
        "サイズ（size）",
        "size",
        SEARCH_FIELD_SIZES,
        (size) => <SearchField size={size} label={SEARCH_LABEL} placeholder={SEARCH_PLACEHOLDER} />,
        280,
      ),
      examples(
        "state",
        "状態",
        [
          { label: "空", render: () => <SearchField label={SEARCH_LABEL} placeholder={SEARCH_PLACEHOLDER} /> },
          {
            label: "入力済み",
            render: () => <SearchField label={SEARCH_LABEL} placeholder={SEARCH_PLACEHOLDER} defaultValue="家庭菜園" />,
          },
          {
            label: "disabled",
            render: () => <SearchField label={SEARCH_LABEL} placeholder={SEARCH_PLACEHOLDER} disabled />,
          },
        ],
        240,
      ),
    ],
  },
  {
    id: "article-card",
    title: "ArticleCard",
    comparisons: [
      compare(
        "layout",
        "レイアウト（layout）",
        "layout",
        ARTICLE_CARD_LAYOUTS,
        (layout) => <ArticleCard layout={layout} article={articles.base} />,
        400,
      ),
      examples(
        "content",
        "中身（layout=vertical）",
        [
          { label: "サムネイルなし", render: () => <ArticleCard article={articles.noThumbnail} /> },
          { label: "有料", render: () => <ArticleCard article={articles.paid} /> },
          { label: "長いタイトル", render: () => <ArticleCard article={articles.longTitle} /> },
          { label: "抜粋なし", render: () => <ArticleCard article={articles.noExcerpt} /> },
        ],
        260,
      ),
      examples(
        "state",
        "状態と組み合わせ（layout=vertical）",
        [
          { label: "未いいね", render: () => <ArticleCard article={articles.base} /> },
          { label: "いいね済み", render: () => <ArticleCard article={articles.base} defaultLiked /> },
          {
            label: "actions に Menu",
            render: () => (
              <ArticleCard article={articles.base} actions={<Menu label="記事のメニュー" items={menuItems} />} />
            ),
          },
        ],
        260,
      ),
    ],
  },
  {
    id: "tabs",
    title: "Tabs",
    comparisons: [
      compare(
        "variant",
        "スタイル（variant）",
        "variant",
        TABS_VARIANTS,
        (variant) => <Tabs variant={variant} label="フィード" items={feedTabs} />,
        400,
      ),
      examples(
        "content",
        "中身（variant=underline）",
        [
          { label: "件数つき", render: () => <Tabs label="プロフィール" items={feedTabsWithCounts} /> },
          { label: "パネルつき", render: () => <Tabs label="プロフィール" items={feedTabsWithPanels} /> },
          { label: "多い（横スクロール）", render: () => <Tabs label="トピック" items={manyTabs} /> },
        ],
        260,
      ),
    ],
  },
  {
    id: "menu",
    title: "Menu",
    comparisons: [
      compare("placement", "表示位置（placement）", "placement", MENU_PLACEMENTS, (placement) => (
        <Menu label="記事のメニュー" placement={placement} items={menuItems} />
      )),
    ],
  },
  {
    id: "dialog",
    title: "Dialog",
    comparisons: [
      compare("size", "サイズ（size）", "size", DIALOG_SIZES, (size) => (
        <DialogDemo size={size} title="記事をシェア">
          この記事のリンクを共有できます。
        </DialogDemo>
      )),
      compare("placement", "表示位置（placement）", "placement", DIALOG_PLACEMENTS, (placement) => (
        <DialogDemo placement={placement} title="記事をシェア">
          この記事のリンクを共有できます。
        </DialogDemo>
      )),
      examples("content", "中身（size=md）", [
        {
          label: "説明とフッター",
          render: () => (
            <DialogDemo title="記事をシェア" description="共有先を選んでください。" withFooter>
              この記事のリンクを共有できます。
            </DialogDemo>
          ),
        },
        {
          label: "長い本文（スクロール）",
          render: () => (
            <DialogDemo title="引用のルール" withFooter>
              {longDialogText.map((line) => (
                <p key={line}>{line}</p>
              ))}
            </DialogDemo>
          ),
        },
      ]),
    ],
  },
  {
    id: "article-header",
    title: "ArticleHeader",
    comparisons: [
      examples(
        "content",
        "中身",
        [
          {
            label: "タイトルと著者",
            render: () => <ArticleHeader title={articleHeading.title} author={profile.author} publishedAt={PUBLISHED_AT} />,
          },
          {
            label: "cover あり",
            render: () => (
              <ArticleHeader
                title={articleHeading.title}
                author={profile.author}
                publishedAt={PUBLISHED_AT}
                cover={articleHeading.cover}
              />
            ),
          },
          {
            label: "lead あり",
            render: () => (
              <ArticleHeader
                title={articleHeading.title}
                author={profile.author}
                publishedAt={PUBLISHED_AT}
                lead={articleHeading.lead}
              />
            ),
          },
          {
            label: "action あり",
            render: () => (
              <ArticleHeader
                title={articleHeading.title}
                author={profile.author}
                publishedAt={PUBLISHED_AT}
                action={
                  <Button variant="secondary" size="sm">
                    フォロー
                  </Button>
                }
              />
            ),
          },
        ],
        400,
      ),
    ],
  },
  {
    id: "breadcrumb",
    title: "Breadcrumb",
    comparisons: [
      examples(
        "content",
        "階層の深さ",
        [
          { label: "2階層", render: () => <Breadcrumb items={breadcrumbs.short} /> },
          { label: "4階層", render: () => <Breadcrumb items={breadcrumbs.deep} /> },
        ],
        400,
      ),
    ],
  },
  {
    id: "table-of-contents",
    title: "TableOfContents",
    comparisons: [
      examples(
        "collapse",
        "件数と折りたたみ（collapseAfter=8）",
        [
          { label: "5件（すべて表示）", render: () => <TableOfContents items={tocItems.slice(0, 5)} /> },
          { label: "12件（折りたたみ）", render: () => <TableOfContents items={tocItems} /> },
        ],
        400,
      ),
      examples(
        "numbered",
        "番号（numbered）",
        [
          { label: "numbered=true", render: () => <TableOfContents items={tocItems.slice(0, 5)} /> },
          { label: "numbered=false", render: () => <TableOfContents items={tocItems.slice(0, 5)} numbered={false} /> },
        ],
        400,
      ),
    ],
  },
  {
    id: "prose",
    title: "Prose",
    comparisons: [compare("size", "文字の大きさ（size）", "size", PROSE_SIZES, (size) => <Prose size={size}>{proseSample}</Prose>, 400)],
  },
  {
    id: "code-block",
    title: "CodeBlock",
    comparisons: [
      examples(
        "label",
        "ラベル",
        [
          { label: "language", render: () => <CodeBlock code={codeSample} language="ts" onCopy={copyWithoutClipboard} /> },
          {
            label: "filename",
            render: () => <CodeBlock code={codeSample} language="ts" filename="water.ts" onCopy={copyWithoutClipboard} />,
          },
          { label: "なし", render: () => <CodeBlock code={codeSample} onCopy={copyWithoutClipboard} /> },
        ],
        260,
      ),
      examples(
        "lines",
        "行番号（showLineNumbers）",
        [
          {
            label: "showLineNumbers=false",
            render: () => <CodeBlock code={codeSample} language="ts" onCopy={copyWithoutClipboard} />,
          },
          {
            label: "showLineNumbers=true",
            render: () => <CodeBlock code={codeSample} language="ts" showLineNumbers onCopy={copyWithoutClipboard} />,
          },
        ],
        400,
      ),
      examples(
        "behaviour",
        "長い行とコピーの失敗",
        [
          {
            label: "長い行（横スクロール）",
            render: () => <CodeBlock code={longLineCode} language="bash" onCopy={copyWithoutClipboard} />,
          },
          {
            label: "コピーに失敗する",
            render: () => <CodeBlock code={codeSample} language="ts" onCopy={copyThatFails} />,
          },
        ],
        400,
      ),
    ],
  },
  {
    id: "link-card",
    title: "LinkCard",
    comparisons: [
      examples(
        "content",
        "中身",
        [
          { label: "サムネイルなし", render: () => <LinkCard {...linkSamples.base} /> },
          { label: "サムネイルあり", render: () => <LinkCard {...linkSamples.base} thumbnail={linkSamples.thumbnail} /> },
          {
            label: "長いタイトル",
            render: () => <LinkCard {...linkSamples.longTitle} thumbnail={linkSamples.thumbnail} />,
          },
        ],
        400,
      ),
    ],
  },
  {
    id: "article-actions",
    title: "ArticleActions",
    comparisons: [
      compare(
        "variant",
        "スタイル（variant）",
        "variant",
        ARTICLE_ACTIONS_VARIANTS,
        (variant) => <ArticleActions variant={variant} likes={LIKES} menuItems={menuItems} />,
        400,
      ),
      examples(
        "state",
        "状態（variant=plain）",
        [
          { label: "未操作", render: () => <ArticleActions likes={LIKES} menuItems={menuItems} /> },
          { label: "いいね済み", render: () => <ArticleActions likes={LIKES} defaultLiked menuItems={menuItems} /> },
          { label: "保存済み", render: () => <ArticleActions likes={LIKES} defaultBookmarked menuItems={menuItems} /> },
          { label: "menuItems なし", render: () => <ArticleActions likes={LIKES} /> },
        ],
        400,
      ),
    ],
  },
  {
    id: "author-profile",
    title: "AuthorProfileCard",
    comparisons: [
      examples(
        "content",
        "中身",
        [
          { label: "名前だけ", render: () => <AuthorProfileCard author={profile.author} /> },
          { label: "bio あり", render: () => <AuthorProfileCard author={profile.author} bio={profile.bio} /> },
          {
            label: "followers あり",
            render: () => <AuthorProfileCard author={profile.author} followers={profile.followers} />,
          },
          {
            label: "links あり",
            render: () => (
              <AuthorProfileCard
                author={profile.author}
                links={[
                  { label: "RSS", href: "/u/kotori/rss", icon: <RssIcon size={14} /> },
                  { label: "ウェブサイト", href: "https://example.com/" },
                ]}
              />
            ),
          },
        ],
        400,
      ),
      examples(
        "following",
        "フォローの状態",
        [
          { label: "following=false", render: () => <AuthorProfileCard author={profile.author} /> },
          { label: "following=true", render: () => <AuthorProfileCard author={profile.author} defaultFollowing /> },
        ],
        400,
      ),
    ],
  },
  {
    id: "status-badge",
    title: "StatusBadge",
    comparisons: [
      compare("tone", "色合い（tone）", "tone", STATUS_BADGE_TONES, (tone) => <StatusBadge tone={tone} label="開催中" />, 120),
      examples(
        "label",
        "長さの違う文字（tone=neutral）",
        [
          { label: "短い", render: () => <StatusBadge label="不明" /> },
          { label: "長い", render: () => <StatusBadge label="古い可能性あり" /> },
        ],
        160,
      ),
    ],
  },
  {
    id: "event-card",
    title: "EventCard",
    comparisons: [
      compare(
        "layout",
        "レイアウト（layout）",
        "layout",
        EVENT_CARD_LAYOUTS,
        (layout) => <EventCard layout={layout} event={events.base} now={LOCAL_NOW} />,
        400,
      ),
      {
        id: "status",
        title: `開催状況（layout=list、now=${LOCAL_NOW}）`,
        minSlotWidth: 260,
        slots: EVENT_STATUSES.map((status) => ({
          label: status,
          render: () => <EventCard event={eventByStatus[status]} now={LOCAL_NOW} />,
        })),
      },
      examples(
        "schedule",
        "開催日時の形（layout=list）",
        [
          { label: "時刻あり", render: () => <EventCard event={events.base} now={LOCAL_NOW} /> },
          { label: "終日", render: () => <EventCard event={events.allDay} now={LOCAL_NOW} /> },
          { label: "期間（年をまたぐ）", render: () => <EventCard event={events.period} now={LOCAL_NOW} /> },
        ],
        260,
      ),
      examples(
        "fee",
        "料金（layout=list）",
        [
          { label: "無料", render: () => <EventCard event={events.free} now={LOCAL_NOW} /> },
          { label: "有料と金額", render: () => <EventCard event={events.base} now={LOCAL_NOW} /> },
          { label: "有料（金額が数字でない）", render: () => <EventCard event={events.paidUnknown} now={LOCAL_NOW} /> },
          { label: "有料（金額が数字でない、注記あり）", render: () => <EventCard event={events.paidUnknownWithNote} now={LOCAL_NOW} /> },
          { label: "不明", render: () => <EventCard event={events.feeUnknown} now={LOCAL_NOW} /> },
        ],
        200,
      ),
      examples(
        "content",
        "中身（layout=list）",
        [
          { label: "項目が欠けている", render: () => <EventCard event={events.sparse} now={LOCAL_NOW} /> },
          { label: "長いイベント名", render: () => <EventCard event={events.longTitle} now={LOCAL_NOW} /> },
          { label: "now を渡さない", render: () => <EventCard event={events.base} /> },
        ],
        260,
      ),
      examples(
        "content-compact",
        "中身（layout=compact）",
        [
          { label: "名前が1行", render: () => <EventCard layout="compact" event={events.base} now={LOCAL_NOW} /> },
          { label: "長いイベント名", render: () => <EventCard layout="compact" event={events.longTitle} now={LOCAL_NOW} /> },
          { label: "項目が欠けている", render: () => <EventCard layout="compact" event={events.sparse} now={LOCAL_NOW} /> },
        ],
        260,
      ),
    ],
  },
  {
    id: "place-card",
    title: "PlaceCard",
    comparisons: [
      compare(
        "layout",
        "レイアウト（layout）",
        "layout",
        PLACE_CARD_LAYOUTS,
        (layout) => <PlaceCard layout={layout} place={places.workspace} />,
        400,
      ),
      {
        id: "amenity",
        title: "設備の状態（layout=list、6つの設備をすべて同じ状態にする）",
        minSlotWidth: 260,
        slots: AMENITY_AVAILABILITIES.map((value) => ({
          label: value,
          render: () => <PlaceCard place={{ ...places.workspace, amenities: allAmenities(value) }} />,
        })),
      },
      {
        id: "amenity-compact",
        title: "設備の状態（layout=compact、アイコンだけ）",
        minSlotWidth: 260,
        slots: AMENITY_AVAILABILITIES.map((value) => ({
          label: value,
          render: () => <PlaceCard layout="compact" place={{ ...places.workspace, amenities: allAmenities(value) }} />,
        })),
      },
      examples(
        "amenity-tiles",
        "詳細ページの設備（AmenityTiles）",
        [
          { label: "公共施設", render: () => <AmenityTiles amenities={places.facility.amenities} /> },
          { label: "作業場所", render: () => <AmenityTiles amenities={places.workspace.amenities ?? []} /> },
        ],
        360,
      ),
      examples(
        "category",
        "場所の種類（layout=list）",
        [
          { label: "公共施設", render: () => <PlaceCard place={places.facility} /> },
          { label: "公園・スポット", render: () => <PlaceCard place={places.park} /> },
          { label: "作業場所", render: () => <PlaceCard place={places.workspace} /> },
        ],
        260,
      ),
      examples(
        "content",
        "中身（layout=list）",
        [
          { label: "名前が1行、設備あり", render: () => <PlaceCard place={places.workspace} /> },
          { label: "長い名前", render: () => <PlaceCard place={places.longName} /> },
          { label: "設備なし", render: () => <PlaceCard place={places.noAmenities} /> },
          { label: "項目が欠けている", render: () => <PlaceCard place={places.sparse} /> },
        ],
        260,
      ),
      examples(
        "content-compact",
        "中身（layout=compact）",
        [
          { label: "名前が1行、設備あり", render: () => <PlaceCard layout="compact" place={places.workspace} /> },
          { label: "長い名前", render: () => <PlaceCard layout="compact" place={places.longName} /> },
          { label: "設備なし", render: () => <PlaceCard layout="compact" place={places.noAmenities} /> },
          { label: "項目が欠けている", render: () => <PlaceCard layout="compact" place={places.sparse} /> },
        ],
        260,
      ),
    ],
  },
  {
    id: "entity-header",
    title: "EntityHeader",
    comparisons: [
      examples(
        "content",
        "中身",
        [
          {
            label: "イベント（ボタン2つ）",
            render: () => <EntityHeader {...entityHeaders.event} status={EVENT_STATUS_BADGES.upcoming} />,
          },
          {
            label: "施設（申込の URL なし）",
            render: () => <EntityHeader {...entityHeaders.place} status={{ label: "営業中", tone: "success" }} />,
          },
          {
            label: "項目が欠けている（ボタンなし）",
            render: () => <EntityHeader title="名称だけが分かっている場所" breadcrumbs={[{ label: "ホーム", href: "/" }, { label: "名称だけが分かっている場所" }]} />,
          },
        ],
        400,
      ),
      examples(
        "status",
        "状態のバッジ（イベント）",
        [
          { label: "中止", render: () => <EntityHeader {...entityHeaders.event} status={EVENT_STATUS_BADGES.cancelled} /> },
          { label: "日程変更", render: () => <EntityHeader {...entityHeaders.event} status={EVENT_STATUS_BADGES.rescheduled} /> },
        ],
        400,
      ),
    ],
  },
  {
    id: "source-attribution",
    title: "SourceAttribution",
    comparisons: [
      compare(
        "variant",
        "表示の形（variant）",
        "variant",
        SOURCE_ATTRIBUTION_VARIANTS,
        (variant) => (
          <SourceAttribution variant={variant} sources={attribution.sources} checkedAt={attribution.checkedAt.fresh} now={LOCAL_NOW} />
        ),
        400,
      ),
      {
        id: "freshness",
        title: `鮮度（variant=full、now=${LOCAL_NOW}、staleAfterDays=90）`,
        minSlotWidth: 260,
        slots: FRESHNESS_STATES.map((freshness) => ({
          label: freshness,
          render: () => (
            <SourceAttribution sources={attribution.sources.slice(0, 1)} checkedAt={attribution.checkedAt[freshness]} now={LOCAL_NOW} />
          ),
        })),
      },
      {
        id: "freshness-inline",
        title: "鮮度（variant=inline）",
        minSlotWidth: 260,
        slots: FRESHNESS_STATES.map((freshness) => ({
          label: freshness,
          render: () => (
            <SourceAttribution
              variant="inline"
              sources={attribution.sources}
              checkedAt={attribution.checkedAt[freshness]}
              now={LOCAL_NOW}
            />
          ),
        })),
      },
      examples(
        "content",
        "中身（variant=full）",
        [
          { label: "出典なし", render: () => <SourceAttribution sources={[]} checkedAt={attribution.checkedAt.fresh} now={LOCAL_NOW} /> },
          {
            label: "カードの下に inline",
            render: () => (
              <EventCard
                event={events.base}
                now={LOCAL_NOW}
                footer={
                  <SourceAttribution
                    variant="inline"
                    sources={attribution.sources}
                    checkedAt={attribution.checkedAt.fresh}
                    now={LOCAL_NOW}
                  />
                }
              />
            ),
          },
        ],
        400,
      ),
    ],
  },
  {
    id: "filter-panel",
    title: "FilterPanel",
    comparisons: [
      compare(
        "layout",
        "レイアウト（layout）",
        "layout",
        FILTER_PANEL_LAYOUTS,
        (layout) => <FilterPanel layout={layout} groups={filterGroups} values={filterValues} clearHref="/events" />,
        260,
      ),
      examples(
        "type",
        "条件のグループの型（layout=inline）",
        [
          {
            label: "checkbox",
            render: () => <FilterPanel layout="inline" groups={[filterGroups[1]]} values={filterValues} clearHref="/events" />,
          },
          {
            label: "radio",
            render: () => <FilterPanel layout="inline" groups={[filterGroups[2]]} values={filterValues} clearHref="/events" />,
          },
          {
            label: "datePreset",
            render: () => <FilterPanel layout="inline" groups={[filterGroups[0]]} values={filterValues} clearHref="/events" />,
          },
        ],
        260,
      ),
      examples(
        "values",
        "選んである値（layout=inline）",
        [
          { label: "なし", render: () => <FilterPanel layout="inline" groups={filterGroups} clearHref="/events" /> },
          {
            label: "4つ",
            render: () => <FilterPanel layout="inline" groups={filterGroups} values={filterValues} clearHref="/events" />,
          },
        ],
        260,
      ),
    ],
  },
  {
    id: "sort-select",
    title: "SortSelect",
    comparisons: [
      {
        id: "value",
        title: "選んでいる値（value）",
        minSlotWidth: 260,
        slots: sortOptions.map((option) => ({
          label: option.value,
          render: () => <SortSelect options={sortOptions} value={option.value} />,
        })),
      },
      examples(
        "hidden",
        "ほかのクエリパラメーター（value=date）",
        [
          { label: "なし", render: () => <SortSelect options={sortOptions} value="date" /> },
          {
            label: "category と q を保つ",
            render: () => (
              <SortSelect
                options={sortOptions}
                value="date"
                hiddenFields={[
                  { name: "category", value: "nature" },
                  { name: "q", value: "星" },
                ]}
              />
            ),
          },
        ],
        260,
      ),
    ],
  },
  {
    id: "pagination",
    title: "Pagination",
    comparisons: [
      examples(
        "page",
        "今のページ（totalPages=20）",
        [1, 4, 10, 17, 20].map((page) => ({
          label: `page=${page}`,
          render: () => <Pagination page={page} totalPages={20} hrefFor={pageHref} />,
        })),
        400,
      ),
      examples(
        "total",
        "全体のページ数（page=2）",
        [
          { label: "totalPages=1（何も出ない）", render: () => <Pagination page={1} totalPages={1} hrefFor={pageHref} /> },
          { label: "totalPages=5", render: () => <Pagination page={2} totalPages={5} hrefFor={pageHref} /> },
        ],
        400,
      ),
      examples(
        "siblings",
        "前後に出すページの数（page=10、totalPages=20）",
        [
          { label: "siblings=1", render: () => <Pagination page={10} totalPages={20} hrefFor={pageHref} /> },
          { label: "siblings=2", render: () => <Pagination page={10} totalPages={20} siblings={2} hrefFor={pageHref} /> },
        ],
        400,
      ),
    ],
  },
  {
    id: "article-page",
    title: "記事ページ（組み合わせ）",
    comparisons: [examples("page", "部品を組んだ記事ページ", [{ label: "記事ページ", render: () => <ArticlePageDemo /> }])],
  },
  {
    id: "provenance-badge",
    title: "ProvenanceBadge",
    comparisons: [compare("source", "値の出どころ（source）", "source", PROVENANCES, (source) => <ProvenanceBadge source={source} />, 120)],
  },
  {
    id: "alert",
    title: "Alert",
    comparisons: [
      compare(
        "tone",
        "種類（tone）",
        "tone",
        ALERT_TONES,
        (tone) => (
          <Alert tone={tone} title="AIの提案を受け取りました">
            4件が確認待ちになりました。
          </Alert>
        ),
        400,
      ),
      examples(
        "content",
        "中身（tone=error）",
        [
          { label: "題だけ", render: () => <Alert tone="error" title="保存できませんでした" /> },
          {
            label: "本文とリンク",
            render: () => (
              <Alert tone="error" title="保存できませんでした" action={{ label: "入力し直す", href: "#group-form-field" }}>
                価格は半角の数字で入力してください。無料なら空にします。
              </Alert>
            ),
          },
        ],
        400,
      ),
    ],
  },
  {
    id: "admin-nav",
    title: "AdminNav",
    comparisons: [
      compare(
        "layout",
        "レイアウト（layout、current=review）",
        "layout",
        ADMIN_NAV_LAYOUTS,
        (layout) => (
          <div style={{ width: "100%", maxWidth: layout === "horizontal" ? 360 : 240 }}>
            <AdminNav layout={layout} items={adminNavItems} current="review" />
          </div>
        ),
        260,
      ),
      examples(
        "open",
        "開いたパネル（layout=collapsed）",
        [
          {
            label: "current=review",
            render: () => (
              <OpenedDisclosure height={220}>
                <AdminNav layout="collapsed" items={adminNavItems} current="review" />
              </OpenedDisclosure>
            ),
          },
          {
            label: "件数なし",
            render: () => (
              <OpenedDisclosure height={220}>
                <AdminNav layout="collapsed" items={adminNavItemsWithoutCount} current="history" />
              </OpenedDisclosure>
            ),
          },
        ],
        260,
      ),
      examples(
        "current",
        "今のページ（layout=vertical）",
        [
          { label: "current=review", render: () => <div style={{ width: 240 }}><AdminNav layout="vertical" items={adminNavItems} current="review" /></div> },
          { label: "current=history", render: () => <div style={{ width: 240 }}><AdminNav layout="vertical" items={adminNavItems} current="history" /></div> },
          { label: "current なし", render: () => <div style={{ width: 240 }}><AdminNav layout="vertical" items={adminNavItems} /></div> },
        ],
        260,
      ),
    ],
  },
  {
    id: "data-table",
    title: "DataTable",
    comparisons: [
      compare(
        "layout",
        "レイアウト（layout、sort=publishedAt desc）",
        "layout",
        DATA_TABLE_LAYOUTS,
        (layout) => (
          <div style={{ width: "100%" }}>
            <DataTable
              layout={layout}
              caption="記事の一覧"
              columns={articleColumns}
              rows={adminArticleRows}
              rowKey={(r) => r.id}
              rowHref={articleRowHref}
              sort={{ key: "publishedAt", direction: "desc" }}
              sortHref={articleSortHref}
            />
          </div>
        ),
        860,
      ),
      examples(
        "state",
        "状態（layout=table）",
        [
          {
            label: "タイトルで昇順",
            render: () => (
              <div style={{ width: "100%" }}>
                <DataTable
                  layout="table"
                  caption="記事の一覧"
                  columns={articleColumns}
                  rows={adminArticleRows}
                  rowKey={(r) => r.id}
                  sort={{ key: "title", direction: "asc" }}
                  sortHref={articleSortHref}
                />
              </div>
            ),
          },
          {
            label: "行がない",
            render: () => (
              <div style={{ width: "100%" }}>
                <DataTable
                  layout="table"
                  caption="記事の一覧"
                  columns={articleColumns}
                  rows={[]}
                  rowKey={(r) => r.id}
                  sortHref={articleSortHref}
                  empty="記事はまだありません。"
                />
              </div>
            ),
          },
        ],
        860,
      ),
    ],
  },
  {
    id: "form-field",
    title: "FormField",
    comparisons: [
      compare(
        "type",
        "入力欄の種類（type）",
        "type",
        FORM_FIELD_TYPES,
        (type) => (
          <div style={{ width: "100%" }}>
            <FormField type={type} name={`sample-${type}`} options={ADMIN_AUTHORS} {...fieldSamples[type]} />
          </div>
        ),
        240,
      ),
      examples(
        "state",
        "状態（type=text）",
        [
          { label: "ふつう", render: () => <div style={{ width: "100%" }}><FormField type="text" name="s1" label="タイトル" defaultValue={firstArticle.title} /></div> },
          {
            label: "必須と説明",
            render: () => (
              <div style={{ width: "100%" }}>
                <FormField type="text" name="s2" label="タイトル" defaultValue={firstArticle.title} required description="記事のカードと記事の冒頭に出ます。" />
              </div>
            ),
          },
          {
            label: "エラー",
            render: () => <div style={{ width: "100%" }}><FormField type="text" name="s3" label="タイトル" required error="タイトルを入力してください" /></div>,
          },
        ],
        240,
      ),
      examples(
        "source",
        "値の出どころ（type=text）",
        [
          { label: "source=ai", render: () => <div style={{ width: "100%" }}><FormField type="text" name="s4" label="タグ" defaultValue="エッセイ、習慣、文章、朝活" source="ai" /></div> },
          { label: "source=human", render: () => <div style={{ width: "100%" }}><FormField type="text" name="s5" label="タグ" defaultValue="エッセイ、習慣、文章" source="human" /></div> },
        ],
        240,
      ),
      examples(
        "form",
        "POST のフォームで送る（送信先は左下に出る）",
        [
          {
            label: "method=post",
            render: () => (
              <form method="post" action={adminPath(`/articles/${firstArticle.id}`)} className="cv-admin-form">
                <FormField type="text" name="title" label="タイトル" defaultValue={firstArticle.title} required />
                <FormField type="date" name="publishedAt" label="公開日" defaultValue={firstArticle.publishedAt} />
                <Button type="submit">保存する</Button>
              </form>
            ),
          },
        ],
        400,
      ),
    ],
  },
  {
    id: "tri-state-field",
    title: "TriStateField",
    comparisons: [
      compare("value", "選んでいる値（value）", "value", AMENITY_AVAILABILITIES, (value) => (
        <TriStateField name={`comments-${value}`} label={commentSetting.label} labels={commentSetting.labels} value={value} />
      ), 260),
      examples(
        "state",
        "状態",
        [
          { label: "value=null（未決定）", render: () => <TriStateField name="comments-null" label={commentSetting.label} labels={commentSetting.labels} value={null} /> },
          {
            label: "必須とエラー",
            render: () => (
              <TriStateField name="comments-err" label={commentSetting.label} labels={commentSetting.labels} value={null} required error="どれか1つを選んでください" />
            ),
          },
          {
            label: "source=ai",
            render: () => (
              <TriStateField name="comments-ai" label={commentSetting.label} labels={commentSetting.labels} value="no" source="ai" description={commentSetting.description} />
            ),
          },
          { label: "既定の文言（ある・ない・不明）", render: () => <TriStateField name="default-labels" label="画像の代替テキスト" value="unknown" /> },
        ],
        260,
      ),
    ],
  },
  {
    id: "review-comparison",
    title: "ReviewComparison",
    comparisons: [
      examples(
        "flag",
        "目立たせる理由（項目1つ）",
        [
          { label: "なし", render: () => <ReviewComparison items={[reviewSamples.same]} /> },
          { label: "changed", render: () => <ReviewComparison items={[reviewSamples.changed]} /> },
          { label: "evidenceMissing", render: () => <ReviewComparison items={[reviewSamples.evidenceMissing]} /> },
          { label: "requiredEmpty", render: () => <ReviewComparison items={[reviewSamples.requiredEmpty]} /> },
        ],
        400,
      ),
      examples(
        "content",
        "中身",
        [
          { label: "長い根拠（折りたたみ）", render: () => <ReviewComparison items={[reviewSamples.longEvidence]} /> },
          { label: "まとめて並べる", render: () => <ReviewComparison items={Object.values(reviewSamples)} /> },
        ],
        400,
      ),
    ],
  },
  {
    id: "revision-timeline",
    title: "RevisionTimeline",
    comparisons: [
      {
        id: "actor",
        title: "変えた主体（履歴1件）",
        minSlotWidth: 260,
        slots: revisionSamples.map((revision) => ({
          label: revision.actor,
          render: () => <RevisionTimeline revisions={[revision]} />,
        })),
      },
      examples(
        "content",
        "中身",
        [
          { label: "新しい順に並べる", render: () => <RevisionTimeline revisions={revisionSamples} /> },
          { label: "履歴がない", render: () => <RevisionTimeline revisions={[]} /> },
        ],
        400,
      ),
    ],
  },
  {
    id: "local-pages",
    title: "地域情報のページ（組み合わせ）",
    comparisons: [
      examples("list", "一覧ページ", [{ label: "イベントの一覧", render: () => <LocalListPageDemo /> }]),
      examples("detail", "詳細ページ", [{ label: "イベントの詳細", render: () => <LocalDetailPageDemo /> }]),
    ],
  },
  ...AREA_SCHEDULE_GROUPS,
  ...AREA_MAP_GROUPS,
  ...AREA_FRAME_GROUPS,
];
