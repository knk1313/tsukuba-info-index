import { distanceLabel, type NearbyPlaceRow } from "@/lib/search/mappers";
import { pinLayout } from "@/area/pin-layout";
import { isPlaced, type Park, type PlacedPark } from "./parks";
import { readPoint, type Point } from "./point";

export interface PlacePosition {
  point: Point;
  approximate: boolean;
}

export interface PlacePositionRow {
  location: unknown;
  entities: { matched: string | null };
}

export interface NearbyPin {
  number: number;
  park: PlacedPark;
  distance: string;
}

export function placePositionFrom(row: PlacePositionRow | null): PlacePosition | null {
  const point = readPoint(row?.location);
  return row && point && { point, approximate: row.entities.matched === "address" };
}

export function nearbyPins(rows: readonly NearbyPlaceRow[], parks: readonly Park[]): NearbyPin[] {
  const byId = new Map(parks.filter(isPlaced).map((park) => [park.id, park]));
  return rows.flatMap((row, index) => {
    const park = byId.get(row.public_id);
    return park ? [{ number: index + 1, park, distance: distanceLabel(row.distance_m) }] : [];
  });
}

export { pinLayout };
