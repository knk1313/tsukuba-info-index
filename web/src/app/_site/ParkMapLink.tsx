import { ParkMapLink as MapEntry } from "@/area/ParkMapLink";
import { PARK_MAP_LABEL, parkMapHref } from "@/lib/parks/parks";

export function ParkMapLink({ cities }: { cities: readonly string[] }) {
  return <MapEntry href={parkMapHref(cities.length === 1 ? cities[0] : undefined)} label={PARK_MAP_LABEL} />;
}
