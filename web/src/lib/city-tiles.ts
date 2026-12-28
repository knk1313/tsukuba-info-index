export interface CityTile {
  slug: string;
  row: number;
  col: number;
  rows: number;
  cols: number;
}

export const CITY_TILES: readonly CityTile[] = [
  { slug: "shimotsuma", row: 1, col: 1, rows: 1, cols: 1 },
  { slug: "tsukuba", row: 1, col: 2, rows: 2, cols: 2 },
  { slug: "tsuchiura", row: 1, col: 4, rows: 2, cols: 1 },
  { slug: "joso", row: 2, col: 1, rows: 1, cols: 1 },
  { slug: "moriya", row: 3, col: 1, rows: 1, cols: 1 },
  { slug: "tsukubamirai", row: 3, col: 2, rows: 1, cols: 1 },
  { slug: "ushiku", row: 3, col: 3, rows: 1, cols: 1 },
  { slug: "ami", row: 3, col: 4, rows: 1, cols: 1 },
  { slug: "toride", row: 4, col: 2, rows: 1, cols: 1 },
  { slug: "ryugasaki", row: 4, col: 3, rows: 1, cols: 1 },
];

export const EVENT_LEVELS = [
  { from: 0, label: "0件" },
  { from: 1, label: "1〜9件" },
  { from: 10, label: "10〜29件" },
  { from: 30, label: "30件以上" },
] as const;

export function eventLevel(events: number): number {
  return EVENT_LEVELS.findLastIndex((level) => events >= level.from);
}
