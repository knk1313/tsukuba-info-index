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
  ["area-calendar", "area-day-strip", "area-weekend-timetable", "area-event-date-rows", "area-venue-events"],
  ["area-next-step", "area-ended-notice", "area-map-link", "area-area-links", "area-category-links"],
  ["area-compound-places", "area-park-map-link", "area-no-events", "area-facility-index"],
  ["area-tile-map", "area-park-map", "area-nearby-map", "area-park-finder", "area-season-map"],
  ["area-open-week", "area-city-tiles"],
  ["area-bloom-band", "area-season-year", "area-season-scene", "area-home-scene", "area-season-mark"],
  ["area-site-header", "area-site-footer", "area-not-found-content", "area-shortcut-icon", "area-sections"],
  ["area-card-grid", "area-fact-table", "area-link-list", "area-results-layout", "area-guide-item", "area-page-text"],
];

export const GROUP_HASH_PREFIX = "#group-";

export function groupElementId(groupId: string): string {
  return `group-${groupId}`;
}
