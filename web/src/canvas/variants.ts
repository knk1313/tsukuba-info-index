import {
  ARTICLE_ACTIONS_VARIANTS,
  ARTICLE_CARD_LAYOUTS,
  AVATAR_SIZES,
  BUTTON_SIZES,
  BUTTON_VARIANTS,
  BYLINE_SIZES,
  DIALOG_SIZES,
  ICON_BUTTON_SIZES,
  ICON_BUTTON_VARIANTS,
  LIKE_BUTTON_SIZES,
  MENU_PLACEMENTS,
  PROSE_SIZES,
  SEARCH_FIELD_SIZES,
  TABS_VARIANTS,
  TAG_SIZES,
  TAG_VARIANTS,
} from "../components";

export const VARIANTS: Record<string, Record<string, readonly string[]>> = {
  button: { variant: BUTTON_VARIANTS, size: BUTTON_SIZES },
  "icon-button": { variant: ICON_BUTTON_VARIANTS, size: ICON_BUTTON_SIZES },
  tag: { variant: TAG_VARIANTS, size: TAG_SIZES },
  avatar: { size: AVATAR_SIZES },
  "like-button": { size: LIKE_BUTTON_SIZES },
  "author-byline": { size: BYLINE_SIZES },
  "search-field": { size: SEARCH_FIELD_SIZES },
  "article-card": { layout: ARTICLE_CARD_LAYOUTS },
  tabs: { variant: TABS_VARIANTS },
  menu: { placement: MENU_PLACEMENTS },
  dialog: { size: DIALOG_SIZES },
  prose: { size: PROSE_SIZES },
  "article-actions": { variant: ARTICLE_ACTIONS_VARIANTS },
};

export const OMITTED: ReadonlyArray<{ group: string; what: string; why: string }> = [
  {
    group: "*",
    what: "スタイル×サイズ×状態のすべての組み合わせ",
    why: "1 行で 1 つの prop だけを変える方針のため。組み合わせは各 prop の行から読み取れる。",
  },
  {
    group: "avatar",
    what: "画像の読み込み失敗",
    why: "見た目は「頭文字（画像なし）」と同じで、存在しない URL を読むとコンソールに 404 が出るため。",
  },
  {
    group: "tabs / like-button",
    what: "制御モード（value / liked を親が持つ）",
    why: "見た目は非制御モードと同じため。",
  },
  {
    group: "article-card",
    what: "headingLevel（2 / 3 / 4）",
    why: "見出しの階層だけが変わり、見た目は同じため。",
  },
  {
    group: "menu / dialog",
    what: "container（ポータル先の変更）",
    why: "既定の document.body で位置とフォーカスが正しく動くため、別の入れ物は不要。",
  },
  {
    group: "menu",
    what: "画面端での自動反転",
    why: "トリガーの画面上の位置で決まるため固定の例にできない。キャンバスを動かしてトリガーを画面端に寄せると確認できる。",
  },
  {
    group: "table-of-contents",
    what: "collapseAfter のいろいろな値",
    why: "折りたたむ件数が変わるだけで、見た目は「12件（折りたたみ）」と同じため。既定の 8 だけを載せる。",
  },
  {
    group: "code-block",
    what: "構文の色分け",
    why: "部品が色分けの機能を持たないため。",
  },
  {
    group: "article-page",
    what: "スクロールに追従する操作バー、マガジンへの収録、関連記事、コメント",
    why: "今回の追加の範囲外で、部品として作っていないため。",
  },
];
