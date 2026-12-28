import Link from "next/link";
import { Fragment } from "react";
import { CITY_TILES, EVENT_LEVELS, eventLevel } from "@/lib/city-tiles";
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
  const tiles = CITY_TILES.flatMap((tile) => cities.filter((c) => c.slug === tile.slug).map((city) => ({ ...tile, city, level: eventLevel(city.events) })));
  const others = cities.filter((c) => !CITY_TILES.some((tile) => tile.slug === c.slug));
  return (
    <>
      {tiles.length > 0 && (
        <div className="app__city-map">
          <ul className={withTotal ? "app__city-tiles has-total" : "app__city-tiles"}>
            {tiles.map(({ slug, row, col, rows, cols, city, level }) => (
              <li
                key={slug}
                className={`app__city-tile app__city-level-${level}`}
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
            <span>これからの催し</span>
            <ul>
              {EVENT_LEVELS.map((step, level) => ({ ...step, level }))
                .filter(({ level }) => level > 0 || tiles.some((tile) => tile.level === 0))
                .map(({ label, level }) => (
                  <li key={label}>
                    <span className={`app__city-shade app__city-level-${level}`} />
                    {label}
                  </li>
                ))}
            </ul>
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
