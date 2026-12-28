import Link from "next/link";
import { Fragment } from "react";
import { ShadeLegend, shadeClass } from "@/components";
import { CITY_STEPS, CITY_TILES } from "@/lib/city-tiles";
import { regionPath } from "@/lib/regions";
import "./CityTiles.css";

export interface CityWithCounts {
  slug: string;
  name: string;
  events: number;
  total: number;
}

function CityName({ name }: { name: string }) {
  return name.split(/(?<=^つくば)(?=みらい)/).map((part, index) => (
    <Fragment key={part}>
      {index > 0 && <wbr />}
      {part}
    </Fragment>
  ));
}

export function CityTiles({ cities, withTotal = false }: { cities: readonly CityWithCounts[]; withTotal?: boolean }) {
  const tiles = CITY_TILES.flatMap((tile) => cities.filter((c) => c.slug === tile.slug).map((city) => ({ ...tile, city })));
  const others = cities.filter((c) => !CITY_TILES.some((tile) => tile.slug === c.slug));
  return (
    <>
      {tiles.length > 0 && (
        <div className="app__city-map">
          <ul className={withTotal ? "app__city-tiles has-total" : "app__city-tiles"}>
            {tiles.map(({ slug, row, col, rows, cols, city }) => (
              <li
                key={slug}
                className={`app__city-tile ${shadeClass(city.events, CITY_STEPS)}`}
                style={{ gridArea: `${row} / ${col} / span ${rows} / span ${cols}` }}
              >
                <Link className="app__city-link" href={regionPath(slug)}>
                  <CityName name={city.name} />
                </Link>
                <span>{`催し ${city.events}件`}</span>
                {withTotal && <span>{`全体 ${city.total}件`}</span>}
              </li>
            ))}
          </ul>
          <div className="app__city-legend">
            <span className="app__city-north" aria-hidden="true">
              北
            </span>
            <ShadeLegend label="これからの催し" steps={CITY_STEPS} withZero={tiles.some(({ city }) => city.events === 0)} />
          </div>
        </div>
      )}
      {others.length > 0 && (
        <ul className="app__links app__city-more">
          {others.map((city) => (
            <li key={city.slug}>
              <Link href={regionPath(city.slug)}>{city.name}</Link>
              {` 催し ${city.events}件`}
              {withTotal && ` 全体 ${city.total}件`}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
