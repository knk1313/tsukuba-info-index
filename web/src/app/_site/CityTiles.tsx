import { CityTiles as CityTilesView } from "@/area/CityTiles";
import { regionPath } from "@/lib/regions";
import { CITY_STEPS, CITY_TILE_GROUPS, TILE_COLUMNS, TILE_KEY } from "@/site/city-tiles";

export interface CityWithCounts {
  slug: string;
  name: string;
  events: number;
  total: number;
}

const TILED = new Set(CITY_TILE_GROUPS.flatMap(({ city, tiles }) => [...(city ? [city] : []), ...tiles]).map(({ slug }) => slug));

export function CityTiles({ cities, withTotal = false }: { cities: readonly CityWithCounts[]; withTotal?: boolean }) {
  const known = new Map(cities.map((city) => [city.slug, city]));
  const groups = CITY_TILE_GROUPS.map(({ key, city: headed, tiles }) => ({
    key,
    heading: headed && { name: headed.name, href: regionPath(headed.slug) },
    tiles: tiles.flatMap((tile) => {
      const city = known.get(tile.slug);
      return city ? [{ ...tile, href: regionPath(tile.slug), events: city.events, total: city.total }] : [];
    }),
  }));
  const others = cities.filter(({ slug }) => !TILED.has(slug)).map((city) => ({ ...city, href: regionPath(city.slug) }));
  return (
    <CityTilesView
      groups={groups}
      others={others}
      steps={CITY_STEPS}
      legend="これからの催し"
      columns={TILE_COLUMNS}
      withTotal={withTotal}
      {...TILE_KEY}
    />
  );
}
