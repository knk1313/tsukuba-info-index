import type { ReactNode } from "react";
import {
  ARTICLE_ACTIONS_VARIANTS,
  ARTICLE_CARD_LAYOUTS,
  ArticleActions,
  ArticleHeader,
  AuthorProfileCard,
  Breadcrumb,
  CodeBlock,
  LinkCard,
  PROSE_SIZES,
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
  BookmarkIcon,
  Button,
  DIALOG_SIZES,
  ExternalIcon,
  FlagIcon,
  ICON_BUTTON_SIZES,
  ICON_BUTTON_VARIANTS,
  IconButton,
  LIKE_BUTTON_SIZES,
  LikeButton,
  LinkIcon,
  MENU_PLACEMENTS,
  Menu,
  PenIcon,
  SEARCH_FIELD_SIZES,
  SearchField,
  ShareIcon,
  TABS_VARIANTS,
  TAG_SIZES,
  TAG_VARIANTS,
  Tabs,
  Tag,
  TrashIcon,
} from "../components";
import { ArticlePageDemo, DialogDemo, TagToggleDemo } from "./demos";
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
    id: "article-page",
    title: "記事ページ（組み合わせ）",
    comparisons: [examples("page", "部品を組んだ記事ページ", [{ label: "記事ページ", render: () => <ArticlePageDemo /> }])],
  },
];
