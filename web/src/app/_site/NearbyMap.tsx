"use client";

import { NearbyMap as NearbyMapView } from "@/area/NearbyMap";
import type { NearbyPin } from "@/lib/parks/nearby";
import type { Point } from "@/lib/parks/point";
import { parkLinks } from "./ParkMap";

export function NearbyMap(props: { name: string; point: Point; pins: readonly NearbyPin[] }) {
  return <NearbyMapView {...props} linksOf={parkLinks} />;
}
