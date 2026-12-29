import { distanceLabel, type NearbyPlaceRow } from "@/lib/search/mappers";
import { besideEachOther, namesWithRoom } from "./labels";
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

const BODY_LIFT = 18;
const CLEARANCE = 32;
const PIN_SIZE = 28;
const NUMBER_WIDTH = 18;
const PLACE = "place";
const PLACE_BODY = "place-body";
const LABEL_RISE = { below: 7, above: 72 };

interface Spot {
  x: number;
  y: number;
}

interface ParkSpot extends Spot {
  id: string;
  name: string;
  number: number;
}

const middle = (values: readonly number[]) => (Math.min(...values) + Math.max(...values)) / 2;
const widening = (group: readonly unknown[]) => (group.length - 1) * NUMBER_WIDTH;

function clearOf(body: Spot, pin: Spot, clearance: number): Spot {
  const [dx, dy] = [pin.x - body.x, pin.y - body.y];
  const distance = Math.hypot(dx, dy);
  if (distance >= clearance) return pin;
  if (distance === 0) return { x: body.x, y: body.y - clearance };
  return { x: body.x + (dx / distance) * clearance, y: body.y + (dy / distance) * clearance };
}

function gathered<T extends ParkSpot>(body: Spot, parks: readonly T[], gather: boolean): (Spot & { group: T[] })[] {
  const pinOf = (group: T[]) => ({
    group,
    ...clearOf(body, { x: middle(group.map(({ x }) => x)), y: middle(group.map(({ y }) => y)) }, CLEARANCE + widening(group) / 2),
  });
  const pins = parks.map((park) => pinOf([park]));
  while (gather) {
    const covers = (a: (typeof pins)[number], b: (typeof pins)[number]) =>
      Math.abs(a.y - b.y) < PIN_SIZE && Math.abs(a.x - b.x) < PIN_SIZE + (widening(a.group) + widening(b.group)) / 2;
    const first = pins.findIndex((a, index) => pins.some((b, other) => other > index && covers(a, b)));
    if (first < 0) break;
    const second = pins.findIndex((b, other) => other > first && covers(pins[first], b));
    const [{ group }] = pins.splice(second, 1);
    pins[first] = pinOf([...pins[first].group, ...group].sort((a, b) => a.number - b.number));
  }
  return pins;
}

export function pinLayout<T extends ParkSpot>(place: Spot & { name: string }, parks: readonly T[], gather: boolean) {
  const body = { x: place.x, y: place.y - BODY_LIFT };
  const spots = besideEachOther(
    gathered(body, parks, gather).map((pin) => ({ ...pin, id: pin.group[0].id, name: pin.group.length > 1 ? null : pin.group[0].name })),
  );
  const names = (rise: number) =>
    namesWithRoom([{ id: PLACE, x: place.x, y: place.y - rise, name: place.name }, { id: PLACE_BODY, ...body, name: null }, ...spots]);
  const labels = (["below", "above"] as const).map((label) => ({ label, named: names(LABEL_RISE[label]) }));
  const { label, named } = labels.find((side) => side.named.has(PLACE)) ?? { label: null, named: labels[0].named };
  named.delete(PLACE);
  return { spots, label, named };
}
