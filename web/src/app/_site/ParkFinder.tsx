"use client";

import { useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import {
  NearestList,
  NoMatchingParks,
  ParkCount as ParkCountView,
  ParkFilters as ParkFiltersView,
  ParkItems,
  ParkSection,
  ParkSelect,
  PositionNote as PositionNoteView,
  UnknownNote as UnknownNoteView,
} from "@/area/ParkFinder";
import { NO_FILTER, PARK_FEATURES, byCity, cityCounts, cityFromSearch, filterParks, isPlaced, unknownFeatureNote, type Park, type ParkFeature, type ParkFilter } from "@/lib/parks/parks";
import { STATION_CREDIT, fromStation, stationFrame, stationsWithParks, type Station } from "@/lib/parks/stations";
import { distanceLabel, placePath } from "@/lib/search/mappers";
import { ParkMap } from "./ParkMap";
import { BLOCK_CREDIT } from "./credits";

function subscribe(changed: () => void) {
  window.addEventListener("popstate", changed);
  return () => window.removeEventListener("popstate", changed);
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
    <ParkFiltersView
      features={PARK_FEATURES}
      pressed={filter.features}
      onChange={(features) => onChange({ ...filter, features })}
      selects={
        <>
          <ParkSelect label="市町村" value={filter.city} onChange={(city) => onChange({ ...filter, city })}>
            <option value="">すべての市町村</option>
            {cities.map((city) => (
              <option key={city.slug} value={city.slug}>
                {city.name}（{city.count}件）
              </option>
            ))}
          </ParkSelect>
          {children}
        </>
      }
    />
  );
}

export function ParkCount({ parks }: { parks: readonly Park[] }) {
  return <ParkCountView total={parks.length} unplaced={parks.filter((park) => !isPlaced(park)).length} />;
}

const entry = (park: Park) => ({ id: park.id, name: park.name, href: placePath("spot", park.id), features: park.features });

export function NearestParks({ parks, station }: { parks: readonly Park[]; station: Station }) {
  const { near, unplaced } = useMemo(() => fromStation(parks, station), [parks, station]);
  return (
    <>
      {near.length > 0 && <NearestList from={station.name} parks={near.map(({ park, meters }) => ({ ...entry(park), distance: distanceLabel(meters) }))} />}
      {unplaced.length > 0 && (
        <ParkSection title={`位置の情報なし（${unplaced.length}件）`}>
          <ParkItems parks={unplaced.map(entry)} />
        </ParkSection>
      )}
    </>
  );
}

export function ParkList({ parks }: { parks: readonly Park[] }) {
  return byCity(parks).map((city) => (
    <ParkSection key={city.slug} title={`${city.name}（${city.parks.length}件）`}>
      <ParkItems parks={city.parks.map(entry)} />
    </ParkSection>
  ));
}

export function PositionNote({ parks, station = null }: { parks: readonly Park[]; station?: Station | null }) {
  return <PositionNoteView placed={parks.some(isPlaced)} credits={[...(parks.some((park) => park.approximate) ? [BLOCK_CREDIT] : []), ...(station ? [STATION_CREDIT] : [])]} />;
}

export function UnknownNote({ features }: { features: readonly ParkFeature[] }) {
  return <UnknownNoteView note={unknownFeatureNote(features)} />;
}

export function ParkFinder({ parks, children }: { parks: readonly Park[]; children?: ReactNode }) {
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
      {children}
      <UnknownNote features={features} />
      {shown.length === 0 ? (
        <NoMatchingParks onClear={() => change(NO_FILTER)} />
      ) : station ? (
        <NearestParks key={[station.id, city, ...features].join()} parks={shown} station={station} />
      ) : (
        <ParkList parks={shown} />
      )}
    </>
  );
}
