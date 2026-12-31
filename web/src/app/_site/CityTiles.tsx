import { CityTiles as CityTilesView } from "@/area/CityTiles";
import { CITY_STEPS, CITY_TILES } from "@/lib/city-tiles";
import { regionPath } from "@/lib/regions";

export interface CityWithCounts {
  slug: string;
  name: string;
  events: number;
  total: number;
}

const label = (name: string) => name.split(/(?<=^つくば)(?=みらい)/).join("|");

export function CityTiles({ cities, withTotal = false }: { cities: readonly CityWithCounts[]; withTotal?: boolean }) {
  const tiles = CITY_TILES.flatMap((tile) =>
    cities.filter((c) => c.slug === tile.slug).map((city) => ({ ...tile, href: regionPath(city.slug), label: label(city.name), events: city.events, total: city.total })),
  );
  const others = cities.filter((c) => !CITY_TILES.some((tile) => tile.slug === c.slug)).map((city) => ({ ...city, href: regionPath(city.slug) }));
  return <CityTilesView groups={[{ key: "all", tiles }]} others={others} steps={CITY_STEPS} legend="これからの催し" north="北" withTotal={withTotal} />;
}
