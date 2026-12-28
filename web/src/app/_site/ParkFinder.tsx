"use client";

import Link from "next/link";
import { useId, useMemo, useState, useSyncExternalStore } from "react";
import { ChevronDownIcon } from "@/components";
import { NO_FILTER, PARK_FEATURES, byCity, cityCounts, cityFromSearch, filterParks, unknownFeatureNote, type Park, type ParkFeature, type ParkFilter } from "@/lib/parks/parks";
import { placePath } from "@/lib/search/mappers";
import { FeatureName, ParkFeatures } from "./ParkFeatures";
import { ParkMap, type PlacedPark } from "./ParkMap";
import "./ParkFinder.css";

const isPlaced = (park: Park): park is PlacedPark => park.point !== null;

function subscribe(changed: () => void) {
  window.addEventListener("popstate", changed);
  return () => window.removeEventListener("popstate", changed);
}

export function ParkFilters({ parks, filter, onChange }: { parks: readonly Park[]; filter: ParkFilter; onChange: (filter: ParkFilter) => void }) {
  const cityId = useId();
  const cities = cityCounts(parks, filter.features);
  return (
    <div className="app__park-filters">
      <div className="app__park-toggles" role="group" aria-label="設備と料金">
        {PARK_FEATURES.map((feature) => {
          const on = filter.features.includes(feature);
          return (
            <button
              key={feature}
              type="button"
              aria-pressed={on}
              onClick={() => onChange({ ...filter, features: on ? filter.features.filter((f) => f !== feature) : [...filter.features, feature] })}
            >
              <FeatureName feature={feature} size={16} />
            </button>
          );
        })}
      </div>
      <div className="app__park-city">
        <label className="bu-entity__sr" htmlFor={cityId}>
          市町村
        </label>
        <select id={cityId} value={filter.city ?? ""} onChange={(event) => onChange({ ...filter, city: event.target.value || null })}>
          <option value="">すべての市町村</option>
          {cities.map((city) => (
            <option key={city.slug} value={city.slug}>
              {city.name}（{city.count}件）
            </option>
          ))}
        </select>
        <ChevronDownIcon size={16} />
      </div>
    </div>
  );
}

export function ParkCount({ parks }: { parks: readonly Park[] }) {
  const unplaced = parks.filter((park) => !isPlaced(park)).length;
  return (
    <p className="app__park-count" role="status">
      {parks.length}件{unplaced > 0 && <span>（{unplaced}件は地図に印なし）</span>}
    </p>
  );
}

export function ParkList({ parks }: { parks: readonly Park[] }) {
  return byCity(parks).map((city) => (
    <section key={city.slug} className="app__section">
      <div className="app__section-head">
        <h2>
          {city.name}（{city.parks.length}件）
        </h2>
      </div>
      <ul className="app__park-list">
        {city.parks.map((park) => (
          <li key={park.id}>
            <Link href={placePath("spot", park.id)} prefetch={false}>
              {park.name}
            </Link>
            <ParkFeatures features={park.features} />
          </li>
        ))}
      </ul>
    </section>
  ));
}

export function PositionNote({ parks }: { parks: readonly Park[] }) {
  if (!parks.some(isPlaced)) return null;
  return (
    <p className="app__guide-note">
      印はおおよその位置。
      {parks.some((park) => park.approximate) && "一部は国土交通省「街区レベル位置参照情報」（2025年）を加工して作成。"}
    </p>
  );
}

export function UnknownNote({ features }: { features: readonly ParkFeature[] }) {
  const note = unknownFeatureNote(features);
  return note && <p className="app__guide-note">{note}</p>;
}

export function ParkFinder({ parks }: { parks: readonly Park[] }) {
  const search = useSyncExternalStore(subscribe, () => window.location.search, () => "");
  const [choice, setChoice] = useState<{ search: string; filter: ParkFilter } | null>(null);
  const linkedCity = useMemo(() => cityFromSearch(search, parks.flatMap((park) => park.city?.slug ?? [])), [search, parks]);
  const filter = choice?.search === search ? choice.filter : { ...NO_FILTER, city: linkedCity };
  const { city, features } = filter;
  const shown = useMemo(() => filterParks(parks, { city, features }), [parks, city, features]);
  const pins = useMemo(() => shown.filter(isPlaced), [shown]);
  const placed = useMemo(() => parks.filter(isPlaced), [parks]);
  const frame = useMemo(() => {
    const own = placed.filter((park) => !city || park.city?.slug === city);
    return own.length > 0 ? own : placed;
  }, [placed, city]);
  const change = (next: ParkFilter) => setChoice({ search, filter: next });
  return (
    <>
      <ParkFilters parks={parks} filter={filter} onChange={change} />
      <ParkCount parks={shown} />
      {placed.length > 0 && <ParkMap parks={pins} frame={frame} label="公園の地図" />}
      <PositionNote parks={parks} />
      <UnknownNote features={features} />
      {shown.length === 0 ? (
        <p className="app__empty">
          条件に合う公園はありません。
          <button type="button" className="app__park-clear" onClick={() => change(NO_FILTER)}>
            条件をクリア
          </button>
        </p>
      ) : (
        <ParkList parks={shown} />
      )}
    </>
  );
}
