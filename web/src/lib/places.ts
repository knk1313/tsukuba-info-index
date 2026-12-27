import type { PlaceAmenityFilter } from "./search/params";

export type PlaceKind = "facility" | "spot" | "workspace";

export interface PlaceKindConfig {
  kind: PlaceKind;
  path: string;
  label: string;
  listHeading: string;
  listDescription: string;
  amenityFilters: readonly PlaceAmenityFilter[];
  feeFilter: boolean;
}

export const PLACE_KINDS: Record<PlaceKind, PlaceKindConfig> = {
  facility: {
    kind: "facility",
    path: "/facilities",
    label: "公共施設",
    listHeading: "つくば周辺の公共施設を探す",
    listDescription:
      "つくば市と周辺の図書館、公民館、体育館、児童館、文化施設を、市町村、種類、設備で探せます。出典と最終確認日時つきです。",
    amenityFilters: ["wifi", "power", "parking", "food_allowed"],
    feeFilter: false,
  },
  spot: {
    kind: "spot",
    path: "/spots",
    label: "公園・スポット",
    listHeading: "つくば周辺の公園とスポットを探す",
    listDescription: "つくば市と周辺の公園、博物館、観光スポットを、市町村、種類、遊具、駐車場、料金で探せます。出典つきです。",
    amenityFilters: ["playground", "sandbox", "parking"],
    feeFilter: true,
  },
  workspace: {
    kind: "workspace",
    path: "/workspaces",
    label: "作業場所",
    listHeading: "つくば周辺の作業場所を探す",
    listDescription: "つくば市と周辺のコワーキングスペースや自習スペースを、Wi-Fi、電源、飲食、個室で探せます。",
    amenityFilters: ["wifi", "power", "food_allowed", "private_room"],
    feeFilter: true,
  },
};

export function placeKindConfig(kind: string): PlaceKindConfig | null {
  return kind in PLACE_KINDS ? PLACE_KINDS[kind as PlaceKind] : null;
}
