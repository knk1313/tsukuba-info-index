export const GROUP_WIDTH = 960;

export const COLUMNS: readonly (readonly string[])[] = [
  ["button", "icon-button", "tag", "avatar", "like-button", "author-byline"],
  ["article-card", "tabs", "search-field", "menu", "dialog"],
  ["article-header", "breadcrumb", "table-of-contents", "prose"],
  ["code-block", "link-card", "article-actions", "author-profile"],
  ["article-page"],
];

export const GROUP_HASH_PREFIX = "#group-";

export function groupElementId(groupId: string): string {
  return `group-${groupId}`;
}
