"use client";

import Link from "next/link";
import { useId, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { ChevronDownIcon } from "@/components";
import { NO_FILTER, PARK_FEATURES, byCity, cityCounts, cityFromSearch, filterParks, unknownFeatureNote, type Park, type ParkFeature, type ParkFilter } from "@/lib/parks/parks";
import { fromStation, stationFrame, stationsWithParks, type Station } from "@/lib/parks/stations";
import { distanceLabel, placePath } from "@/lib/search/mappers";
import { FeatureName, ParkFeatures } from "./ParkFeatures";
import { ParkMap, type PlacedPark } from "./ParkMap";
import "./ParkFinder.css";

const STEP = 20;

const isPlaced = (park: Park): park is PlacedPark => park.point !== null;

function subscribe(changed: () => void) {
  window.addEventListener("popstate", changed);
  return () => window.removeEventListener("popstate", changed);
}

function ParkSelect({ label, value, onChange, children }: { label: string; value: string | null; onChange: (value: string | null) => void; children: ReactNode }) {
  const id = useId();
  return (
    <div className="app__park-select">
      <label className="bu-entity__sr" htmlFor={id}>
        {label}
      </label>
      <select id={id} value={value ?? ""} onChange={(event) => onChange(event.target.value || null)}>
        {children}
      </select>
      <ChevronDownIcon size={16} />
    </div>
  );
}

export function StationSelect({ stations, station, onChange }: { stations: readonly Station[]; station: Station | null; onChange: (station: Station | null) => void }) {
  if (stations.length === 0) return null;
  return (
    <ParkSelect label="並び順" value={station?.id ?? null} onChange={(id) => onChange(stations.find((s) => s.id === id) ?? null)}>
      <option value="">市町村ごと</option>
      {stations.map(({ id, name }) => (
        <option key={id} value={id}>
          {name}から近い順
        </option>
      ))}
    </ParkSelect>
  );
}

export function ParkFilters({ parks, filter, onChange, children }: { parks: readonly Park[]; filter: ParkFilter; onChange: (filter: ParkFilter) => void; children?: ReactNode }) {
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
      <div className="app__park-selects">
        <ParkSelect label="市町村" value={filter.city} onChange={(city) => onChange({ ...filter, city })}>
          <option value="">すべての市町村</option>
          {cities.map((city) => (
            <option key={city.slug} value={city.slug}>
              {city.name}（{city.count}件）
            </option>
          ))}
        </ParkSelect>
        {children}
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

function ParkLink({ park }: { park: Park }) {
  return (
    <Link href={placePath("spot", park.id)} prefetch={false}>
      {park.name}
    </Link>
  );
}

export function NearestParks({ parks, station }: { parks: readonly Park[]; station: Station }) {
  const list = useRef<HTMLOListElement>(null);
  const [shown, setShown] = useState(STEP);
  const { near, unplaced } = useMemo(() => fromStation(parks, station), [parks, station]);
  const left = near.length - shown;
  const more = () => {
    flushSync(() => setShown(shown + STEP));
    list.current?.children[shown]?.querySelector("a")?.focus();
  };
  return (
    <>
      {near.length > 0 && (
        <section className="app__section">
          <div className="app__section-head">
            <h2>
              {station.name}から近い順（{near.length}件）
            </h2>
          </div>
          <ol ref={list} className="app__park-list">
            {near.slice(0, shown).map(({ park, meters }) => (
              <li key={park.id}>
                <ParkLink park={park} />
                <div className="app__park-facts">
                  <span>直線で{distanceLabel(meters)}</span>
                  <ParkFeatures features={park.features} />
                </div>
              </li>
            ))}
          </ol>
          {left > 0 && (
            <button type="button" className="app__park-more" onClick={more}>
              もっと見る（残り{left}件）
            </button>
          )}
        </section>
      )}
      {unplaced.length > 0 && (
        <section className="app__section">
          <div className="app__section-head">
            <h2>位置の情報なし（{unplaced.length}件）</h2>
          </div>
          <ParkItems parks={unplaced} />
        </section>
      )}
    </>
  );
}

function ParkItems({ parks }: { parks: readonly Park[] }) {
  return (
    <ul className="app__park-list">
      {parks.map((park) => (
        <li key={park.id}>
          <ParkLink park={park} />
          <ParkFeatures features={park.features} />
        </li>
      ))}
    </ul>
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
      <ParkItems parks={city.parks} />
    </section>
  ));
}

export function PositionNote({ parks, station = null }: { parks: readonly Park[]; station?: Station | null }) {
  if (!parks.some(isPlaced)) return null;
  return (
    <p className="app__guide-note">
      印はおおよその位置。
      {parks.some((park) => park.approximate) && "一部は国土交通省「街区レベル位置参照情報」（2025年）を加工して作成。"}
      {station && "駅の位置は国土交通省「国土数値情報（鉄道データ）」（2023年）を加工して作成。"}
    </p>
  );
}

export function UnknownNote({ features }: { features: readonly ParkFeature[] }) {
  const note = unknownFeatureNote(features);
  return note && <p className="app__guide-note">{note}</p>;
}

export function ParkFinder({ parks }: { parks: readonly Park[] }) {
  const search = useSyncExternalStore(subscribe, () => window.location.search, () => "");
  const [choice, setChoice] = useState<{ search: string; filter: ParkFilter; station: Station | null } | null>(null);
  const linkedCity = useMemo(() => cityFromSearch(search, parks.flatMap((park) => park.city?.slug ?? [])), [search, parks]);
  const { filter, station } = choice?.search === search ? choice : { filter: { ...NO_FILTER, city: linkedCity }, station: null };
  const { city, features } = filter;
  const shown = useMemo(() => filterParks(parks, { city, features }), [parks, city, features]);
  const pins = useMemo(() => shown.filter(isPlaced), [shown]);
  const placed = useMemo(() => parks.filter(isPlaced), [parks]);
  const stations = useMemo(() => stationsWithParks(parks), [parks]);
  const frame = useMemo(() => {
    const own = placed.filter((park) => !city || park.city?.slug === city);
    const framed = own.length > 0 ? own : placed;
    return station ? stationFrame(framed, station) : framed;
  }, [placed, city, station]);
  const change = (next: ParkFilter) => setChoice({ search, station, filter: next });
  return (
    <>
      <ParkFilters parks={parks} filter={filter} onChange={change}>
        <StationSelect stations={stations} station={station} onChange={(next) => setChoice({ search, filter, station: next })} />
      </ParkFilters>
      <ParkCount parks={shown} />
      {placed.length > 0 && <ParkMap parks={pins} frame={frame} label="公園の地図" station={station} />}
      <PositionNote parks={parks} station={station} />
      <UnknownNote features={features} />
      {shown.length === 0 ? (
        <p className="app__empty">
          条件に合う公園はありません。
          <button type="button" className="app__park-clear" onClick={() => change(NO_FILTER)}>
            条件をクリア
          </button>
        </p>
      ) : station ? (
        <NearestParks key={[station.id, city, ...features].join()} parks={shown} station={station} />
      ) : (
        <ParkList parks={shown} />
      )}
    </>
  );
}
