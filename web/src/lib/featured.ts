import type { PlaceCardRow } from "./search/mappers";
import type { Region } from "./search/repository";

type FeaturedKind = "facility" | "spot";

export const FEATURED_PLACES: Record<FeaturedKind, readonly { id: string; name: string }[]> = {
  facility: [
    { id: "d7a584438b", name: "つくば市 洞峰公園 プール" },
    { id: "2a662562e2", name: "阿見町 阿見町立実穀ふれあいセンター" },
    { id: "a471a7546f", name: "土浦市 雅電設ファミリー球場新治（新治運動公園野球場）" },
    { id: "a67dee7264", name: "守谷市 もりりん中央（中央公民館）" },
    { id: "504d15675d", name: "つくば市 谷田部総合体育館" },
    { id: "a52158664e", name: "常総市 常総市立図書館" },
    { id: "577802c900", name: "阿見町 阿見町立図書館" },
    { id: "504ea28183", name: "土浦市 川口運動公園（テニスコート）" },
    { id: "8d50f099dc", name: "守谷市 もりりん高野（高野公民館）" },
    { id: "8cb1a801fb", name: "つくば市 桜総合体育館" },
    { id: "3fa2fa83b6", name: "常総市 生涯学習センター" },
    { id: "a375a1d7a1", name: "阿見町 阿見町立本郷ふれあいセンター" },
    { id: "bae81c2683", name: "土浦市 都和公民館" },
    { id: "83b58cbde0", name: "守谷市 もりりん郷州（郷州公民館）" },
    { id: "be18e11971", name: "つくば市 セキショウ・チャレンジスタジアム" },
    { id: "8e4ae8fce2", name: "常総市 石下文化センター" },
    { id: "1caf2c2137", name: "阿見町 阿見町立中央公民館" },
    { id: "c33b3c1f07", name: "土浦市 三中地区公民館" },
    { id: "30dfc5dd6a", name: "守谷市 もりりん北守谷（北守谷公民館）" },
    { id: "3f15800580", name: "つくば市 みどりのプール" },
    { id: "5e0f20cbb3", name: "常総市 吉野サン・ビレッジ テニスコート" },
    { id: "7e774803e3", name: "阿見町 阿見町立吉原交流センター" },
    { id: "b9731e2787", name: "土浦市 神立地区コミュニティセンター" },
    { id: "a29332f288", name: "守谷市 立沢公園テニスコート" },
    { id: "c9f248cfaf", name: "つくば市 子育て総合支援センター" },
    { id: "ec0685ebbd", name: "常総市 地域交流センター（豊田城）" },
    { id: "1922406c3e", name: "阿見町 阿見町立かすみ公民館" },
    { id: "a40e098ca2", name: "土浦市 六中地区公民館" },
    { id: "82f8178db9", name: "守谷市 松ケ丘公園テニスコート" },
    { id: "4555811da4", name: "常総市 大生公民館" },
  ],
  spot: [
    { id: "ebc566bed7", name: "つくば市 中央公園" },
    { id: "4c7a39cc2e", name: "阿見町 あみプレミアム・アウトレット" },
    { id: "61c30139aa", name: "つくば市 筑波北部公園" },
    { id: "82934253aa", name: "守谷市 ログハウス公園" },
    { id: "54792b2579", name: "つくば市 二の宮公園" },
    { id: "6b77f1ae44", name: "つくば市 小貝川スポーツ公園" },
    { id: "40e7cc8cdf", name: "つくば市 大清水公園" },
    { id: "fcc364f2f5", name: "守谷市 板戸井公園" },
    { id: "82cc6d6e08", name: "つくば市 かつらぎ公園" },
    { id: "2ae4015f53", name: "守谷市 けやき台公園" },
    { id: "90e5bda70d", name: "守谷市 さくら公園" },
    { id: "f01f30a759", name: "守谷市 くわがた公園" },
    { id: "a044d46566", name: "守谷市 松ケ丘公園" },
  ],
};

export interface FeaturedRow extends Pick<PlaceCardRow, "address" | "hours_text" | "fee_text" | "is_free"> {
  place_amenities: { amenity: string; value: string }[];
  entities: {
    public_id: string;
    name: string;
    kind: string;
    cities: { slug: string; name: string } | null;
    categories: { name: string } | null;
    entity_areas: { areas: { slug: string; name: string } }[];
  };
}

export interface FeaturedPlace extends PlaceCardRow {
  city_slug: string | null;
  area_slugs: string[];
}

export type FeaturedPlaces = Record<FeaturedKind, FeaturedPlace[]>;

function toFeaturedPlace({ entities, place_amenities, ...place }: FeaturedRow): FeaturedPlace {
  const areas = entities.entity_areas.map((entry) => entry.areas).sort((a, b) => a.name.localeCompare(b.name, "ja"));
  return {
    ...place,
    public_id: entities.public_id,
    name: entities.name,
    city_slug: entities.cities?.slug ?? null,
    city_name: entities.cities?.name ?? null,
    category_name: entities.categories?.name ?? null,
    area_slugs: areas.map(({ slug }) => slug),
    area_names: areas.map(({ name }) => name),
    amenities: Object.fromEntries(place_amenities.map(({ amenity, value }) => [amenity, value])),
  };
}

export function toFeaturedPlaces(rows: readonly FeaturedRow[]): FeaturedPlaces {
  const listed = (kind: FeaturedKind) =>
    FEATURED_PLACES[kind].flatMap(({ id }) => rows.filter(({ entities }) => entities.public_id === id && entities.kind === kind).map(toFeaturedPlace));
  return { facility: listed("facility"), spot: listed("spot") };
}

export function inRegion({ slug, region_type }: Pick<Region, "slug" | "region_type">): (place: FeaturedPlace) => boolean {
  return ({ city_slug, area_slugs }) => (region_type === "city" ? city_slug === slug : area_slugs.includes(slug));
}

export function featuredFirst(featured: readonly PlaceCardRow[], usual: readonly PlaceCardRow[], size: number): PlaceCardRow[] {
  const shown = new Set(featured.map(({ public_id }) => public_id));
  return [...featured, ...usual.filter(({ public_id }) => !shown.has(public_id))].slice(0, size);
}
