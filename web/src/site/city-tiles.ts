export interface CityTile {
  slug: string;
  label: string;
  row: number;
  col: number;
  rows: number;
  cols: number;
}

export interface CityTileGroup {
  key: string;
  city?: { slug: string; name: string };
  tiles: readonly CityTile[];
}

const CITY_TILES: readonly CityTile[] = [
  { slug: "shimotsuma", label: "下妻市", row: 1, col: 1, rows: 1, cols: 1 },
  { slug: "tsukuba", label: "つくば市", row: 1, col: 2, rows: 2, cols: 2 },
  { slug: "tsuchiura", label: "土浦市", row: 1, col: 4, rows: 2, cols: 1 },
  { slug: "joso", label: "常総市", row: 2, col: 1, rows: 1, cols: 1 },
  { slug: "moriya", label: "守谷市", row: 3, col: 1, rows: 1, cols: 1 },
  { slug: "tsukubamirai", label: "つくば|みらい市", row: 3, col: 2, rows: 1, cols: 1 },
  { slug: "ushiku", label: "牛久市", row: 3, col: 3, rows: 1, cols: 1 },
  { slug: "ami", label: "阿見町", row: 3, col: 4, rows: 1, cols: 1 },
  { slug: "toride", label: "取手市", row: 4, col: 2, rows: 1, cols: 1 },
  { slug: "ryugasaki", label: "龍ケ崎市", row: 4, col: 3, rows: 1, cols: 1 },
];

export const CITY_TILE_GROUPS: readonly CityTileGroup[] = [{ key: "cities", tiles: CITY_TILES }];

export const TILE_COLUMNS: number | undefined = undefined;

export const TILE_KEY: { north?: string; note?: string; noZeroNote?: string } = { north: "北" };

export const CITY_STEPS = [1, 10, 20, 50] as const;
