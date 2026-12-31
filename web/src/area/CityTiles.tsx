import { Fragment } from "react";
import { ShadeLegend, shadeClass, type ShadeSteps } from "../components";
import { Link } from "../platform/link";
import "./CityTiles.css";

export interface TileCounts {
  events: number;
  total: number;
}

export interface Tile extends TileCounts {
  slug: string;
  href: string;
  label: string;
  row: number;
  col: number;
  rows?: number;
  cols?: number;
}

export interface TileGroup {
  key: string;
  heading?: { name: string; href: string };
  tiles: readonly Tile[];
}

export interface UntiledArea extends TileCounts {
  slug: string;
  href: string;
  name: string;
}

interface CityTilesProps {
  groups: readonly TileGroup[];
  others?: readonly UntiledArea[];
  steps: ShadeSteps;
  legend: string;
  withTotal?: boolean;
  columns?: number;
  north?: string;
  note?: string;
  noZeroNote?: string;
}

function TileName({ label }: { label: string }) {
  return label.split("|").map((part, index) => (
    <Fragment key={part}>
      {index > 0 && <wbr />}
      {part}
    </Fragment>
  ));
}

export function CityTiles({ groups, others = [], steps, legend, withTotal = false, columns, north, note, noZeroNote }: CityTilesProps) {
  const shown = groups.filter(({ tiles }) => tiles.length > 0);
  const withZero = shown.some(({ tiles }) => tiles.some(({ events }) => events === 0));
  const headed = shown.some(({ heading }) => heading);
  const list = (tiles: readonly Tile[]) => (
    <ul className={withTotal ? "app__city-tiles has-total" : "app__city-tiles"} style={columns === undefined ? undefined : { gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
      {tiles.map(({ slug, href, label, row, col, rows, cols, events, total }) => (
        <li
          key={slug}
          className={`app__city-tile ${shadeClass(events, steps)}`}
          style={{ gridArea: `${row} / ${col} / span ${rows ?? 1} / span ${cols ?? 1}` }}
        >
          <Link className="app__city-link" href={href}>
            <TileName label={label} />
          </Link>
          <span>{`催し ${events}件`}</span>
          {withTotal && <span>{`全体 ${total}件`}</span>}
        </li>
      ))}
    </ul>
  );
  const key = (
    <div className="app__city-legend">
      {north && (
        <span className="app__city-north" aria-hidden="true">
          {north}
        </span>
      )}
      <ShadeLegend label={legend} steps={steps} withZero={withZero} />
      {note !== undefined && (
        <p className="app__city-note">
          {note}
          {withZero && noZeroNote}
        </p>
      )}
    </div>
  );
  return (
    <>
      {shown.length > 0 &&
        (headed ? (
          <div className="app__city-maps">
            {shown.map(({ key: groupKey, heading, tiles }) => (
              <div key={groupKey} className="app__city-map">
                {heading && (
                  <h3 className="app__city-name">
                    <Link href={heading.href}>{heading.name}</Link>
                  </h3>
                )}
                {list(tiles)}
              </div>
            ))}
            {key}
          </div>
        ) : (
          <div className="app__city-map">
            {list(shown.flatMap(({ tiles }) => tiles))}
            {key}
          </div>
        ))}
      {others.length > 0 && (
        <ul className="app__links app__city-more">
          {others.map((area) => (
            <li key={area.slug}>
              <Link href={area.href}>{area.name}</Link>
              {` 催し ${area.events}件`}
              {withTotal && ` 全体 ${area.total}件`}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
