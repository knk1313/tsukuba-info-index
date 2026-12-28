import { getEventStatus } from "@/components";
import { toEventSummary, type EventRow } from "./search/mappers";

export interface EventPlace {
  event_id: string;
  place: { public_id: string; kind: string; name: string };
}

export interface Venue {
  name: string;
  place: EventPlace["place"] | null;
  events: EventRow[];
}

interface Building extends Venue {
  key: string;
}

const LEAST_EVENTS = 2;
const PREFIX_LENGTH = 4;
const NOT_ONE_BUILDING = /\/|、|\(\d\)|[①-⑳⑴-⒇]|オンライン|各所|各地|市内|町内/;
const NO_BUILDING_NAMED = /^(?:当館|同館|(?:地下)?\d+\s*(?:階|F))/;
const APART = /別館|分館|分室/;

function buildingName(venue: string | null, city: string): string | null {
  const text = venue?.normalize("NFKC").trim();
  if (!venue || !text || NOT_ONE_BUILDING.test(text) || NOT_ONE_BUILDING.test(venue) || NO_BUILDING_NAMED.test(text)) return null;
  const words = text.split(/\s+/);
  if (words[0] === city) words.shift();
  const last = words.findIndex((word) => APART.test(word));
  return words.slice(0, Math.max(last, 0) + 1).join(" ").replace(/(?:\([^()]*\))+$/, "") || null;
}

function keyOf(building: string, city: string): string {
  const oneKe = (text: string) => text.replace(/ヶ/g, "ケ");
  const name = oneKe(building.normalize("NFKC").replace(/\s/g, "")).replace(/^茨城県(?![立庁民])/, "");
  const rest = name.startsWith(oneKe(city)) ? name.slice(city.length) : name;
  return /^(?:役所|役場|民)/.test(rest) ? name : rest.replace(/^立/, "");
}

function collect(rows: readonly EventRow[], links: ReadonlyMap<string, EventPlace["place"]>, city: string): Building[] {
  const buildings = new Map<string, Building>();
  for (const row of rows) {
    const place = links.get(row.public_id) ?? null;
    const name = place?.name ?? buildingName(row.venue_name, city);
    const key = name && keyOf(name, city);
    if (!name || !key) continue;
    const id = place ? `place:${place.public_id}` : key;
    const known = buildings.get(id);
    if (!known) buildings.set(id, { key, name, place, events: [row] });
    else {
      known.events.push(row);
      if (name.length > known.name.length) known.name = name;
    }
  }
  return [...buildings.values()];
}

function isRoomOf(room: string, building: string): boolean {
  const rest = room.slice(building.length);
  return building.length >= PREFIX_LENGTH && room.startsWith(building) && !/^\d\d/.test(building.slice(-1) + rest) && !rest.startsWith("・") && !APART.test(rest);
}

function withRooms(buildings: readonly Building[]): Building[] {
  const hosts = buildings.filter(({ place }) => place);
  const rest = buildings.filter(({ place }) => !place).sort((a, b) => a.key.length - b.key.length);
  for (const building of rest) {
    const [host] = hosts
      .filter(({ key }) => building.key === key || isRoomOf(building.key, key))
      .sort((a, b) => b.key.length - a.key.length);
    if (host) host.events.push(...building.events);
    else hosts.push(building);
  }
  return hosts;
}

export function venuesOf(events: readonly EventRow[], places: readonly EventPlace[], city: string, now: Date): Venue[] {
  const once = [...new Map(events.map((row) => [row.public_id, row])).values()];
  const coming = once.filter((row) => ["upcoming", "ongoing"].includes(getEventStatus(toEventSummary(row), now.toISOString())));
  const order = new Map(coming.map((row, index) => [row, index]));
  const at = (row: EventRow) => order.get(row) ?? 0;
  return withRooms(collect(coming, new Map(places.map(({ event_id, place }) => [event_id, place])), city))
    .filter((building) => building.events.length >= LEAST_EVENTS)
    .map(({ name, place, events: own }) => ({ name, place, events: own.sort((a, b) => at(a) - at(b)) }))
    .sort((a, b) => b.events.length - a.events.length || at(a.events[0]) - at(b.events[0]));
}
