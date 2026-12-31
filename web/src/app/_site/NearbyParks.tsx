import { AroundPlace, NearbyParks as NearbyParksView } from "@/area/NearbyParks";
import type { NearbyPin, PlacePosition } from "@/lib/parks/nearby";
import { distanceLabel, toPlaceSummary, type NearbyPlaceRow } from "@/lib/search/mappers";
import { NearbyMap } from "./NearbyMap";
import { BLOCK_CREDIT, DISTANCE_CREDIT } from "./credits";

export function NearbyParks({ parks, heading, pins = [] }: { parks: readonly NearbyPlaceRow[]; heading: string; pins?: readonly NearbyPin[] }) {
  const numbers = new Map(pins.map(({ park, number }) => [park.id, number]));
  const listed = parks.map((row) => ({
    id: row.public_id,
    place: { ...toPlaceSummary(row, row.kind), distance: distanceLabel(row.distance_m) },
    number: numbers.get(row.public_id),
  }));
  return <NearbyParksView parks={listed} heading={heading} credit={DISTANCE_CREDIT} numbered={pins.length > 0} />;
}

interface AroundProps {
  id: string;
  name: string;
  position: PlacePosition | null;
  parks: readonly NearbyPlaceRow[];
  pins: readonly NearbyPin[];
}

export function Around({ id, name, position, parks, pins }: AroundProps) {
  if (!position) return <NearbyParks parks={parks} heading="近くの公園" />;
  return (
    <>
      <AroundPlace map={<NearbyMap key={id} name={name} point={position.point} pins={pins} />} credit={parks.length === 0 && position.approximate && BLOCK_CREDIT} />
      <NearbyParks parks={parks} heading="近くの公園" pins={pins} />
    </>
  );
}
