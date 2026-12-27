export const GROUP_WIDTH = 960;

export const COLUMNS: readonly (readonly string[])[] = [
  ["button", "icon-button", "tag", "avatar", "like-button", "author-byline"],
  ["article-card", "tabs", "nav-menu", "shortcut-links", "search-field", "menu", "dialog"],
  ["article-header", "breadcrumb", "table-of-contents", "prose"],
  ["code-block", "link-card", "article-actions", "author-profile"],
  ["article-page"],
  ["status-badge", "event-card", "place-card", "entity-header"],
  ["source-attribution", "filter-panel", "sort-select", "pagination"],
  ["local-pages"],
  ["provenance-badge", "alert", "admin-nav", "data-table"],
  ["form-field", "tri-state-field"],
  ["review-comparison", "revision-timeline"],
];

export const GROUP_HASH_PREFIX = "#group-";

export function groupElementId(groupId: string): string {
  return `group-${groupId}`;
}
