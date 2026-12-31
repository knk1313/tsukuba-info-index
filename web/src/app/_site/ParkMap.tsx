"use client";

import { ParkCard as ParkCardView, ParkMap as ParkMapView } from "@/area/ParkMap";
import type { Park, PlacedPark } from "@/lib/parks/parks";
import type { Point } from "@/lib/parks/point";
import type { Station } from "@/lib/parks/stations";
import { placePath } from "@/lib/search/mappers";
import { mapUrl } from "./MapLink";

export function parkLinks({ id, name, address, city }: Park) {
  return { href: placePath("spot", id), directions: mapUrl({ name, address, city: city?.name ?? null }) };
}

export function ParkCard({ park, beside, onClose }: { park: Park; beside?: string; onClose: () => void }) {
  return <ParkCardView park={park} beside={beside} {...parkLinks(park)} onClose={onClose} />;
}

interface ParkMapProps {
  parks: readonly PlacedPark[];
  frame: readonly { point: Point }[];
  label: string;
  station?: Station | null;
}

export function ParkMap(props: ParkMapProps) {
  return <ParkMapView {...props} linksOf={parkLinks} />;
}
