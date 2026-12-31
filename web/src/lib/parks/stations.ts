import type { Park } from "./parks";
import type { Point } from "./point";

export interface Station {
  id: string;
  name: string;
  point: Point;
}

export const STATION_CREDIT = "駅の位置は国土交通省「国土数値情報（鉄道データ）」（2023年）を加工して作成。";

const EARTH_RADIUS = 6_371_000;
const NEAR = 2000;
const PARKS_TO_OFFER = 3;
const MOST_OFFERED = 8;
const FRAMED = 10;

const at = (id: string, name: string, lat: number, lng: number): Station => ({ id, name: `${name}駅`, point: { lat, lng } });

export const STATIONS: readonly Station[] = [
  at("tsukuba", "つくば", 36.08243, 140.11055),
  at("kenkyu-gakuen", "研究学園", 36.08217, 140.08228),
  at("bampaku-kinenkoen", "万博記念公園", 36.0584, 140.05937),
  at("midorino", "みどりの", 36.02992, 140.05621),
  at("miraidaira", "みらい平", 35.99441, 140.03834),
  at("moriya", "守谷", 35.95002, 139.99201),
  at("shin-moriya", "新守谷", 35.96641, 139.98578),
  at("minami-moriya", "南守谷", 35.93409, 140.00276),
  at("tsuchiura", "土浦", 36.07859, 140.20624),
  at("arakawaoki", "荒川沖", 36.0306, 140.16598),
  at("hitachino-ushiku", "ひたち野うしく", 36.00748, 140.15835),
  at("ushiku", "牛久", 35.97518, 140.14102),
];

const radians = (degrees: number) => (degrees * Math.PI) / 180;

function metersBetween(a: Point, b: Point): number {
  const lat = Math.sin(radians(b.lat - a.lat) / 2);
  const lng = Math.sin(radians(b.lng - a.lng) / 2);
  return 2 * EARTH_RADIUS * Math.asin(Math.sqrt(lat ** 2 + Math.cos(radians(a.lat)) * Math.cos(radians(b.lat)) * lng ** 2));
}

export function fromStation<T extends Park>(parks: readonly T[], station: Station): { near: { park: T; meters: number }[]; unplaced: T[] } {
  return {
    near: parks.flatMap((park) => (park.point ? [{ park, meters: metersBetween(station.point, park.point) }] : [])).sort((a, b) => a.meters - b.meters),
    unplaced: parks.filter((park) => !park.point),
  };
}

export function stationsWithParks(parks: readonly Park[]): Station[] {
  const counted = STATIONS.map((station) => ({ station, count: fromStation(parks, station).near.filter(({ meters }) => meters <= NEAR).length }));
  const offered = counted
    .filter(({ count }) => count >= PARKS_TO_OFFER)
    .sort((a, b) => b.count - a.count)
    .slice(0, MOST_OFFERED)
    .map(({ station }) => station);
  return STATIONS.filter((station) => offered.includes(station));
}

export function stationFrame(parks: readonly Park[], station: Station): { point: Point }[] {
  const nearest = fromStation(parks, station).near.slice(0, FRAMED);
  return [station, ...nearest.flatMap(({ park: { point } }) => (point ? [{ point }] : []))];
}
