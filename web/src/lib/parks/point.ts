export interface Point {
  lat: number;
  lng: number;
}

const HAS_SRID = 0x20000000;
const FLAT_POINT = 1;
const DEGREES = 4326;

function onGlobe(lng: unknown, lat: unknown): Point | null {
  if (typeof lng !== "number" || typeof lat !== "number") return null;
  return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : null;
}

function fromEwkb(hex: string): Point | null {
  if (!/^(?:[\da-f]{2}){21,25}$/i.test(hex)) return null;
  const bytes = new DataView(Uint8Array.from(hex.match(/../g) ?? [], (pair) => parseInt(pair, 16)).buffer);
  const order = bytes.getUint8(0);
  if (order > 1) return null;
  const little = order === 1;
  const type = bytes.getUint32(1, little);
  const start = type === (HAS_SRID | FLAT_POINT) ? 9 : 5;
  if (start === 5 && type !== FLAT_POINT) return null;
  if (bytes.byteLength !== start + 16) return null;
  if (start === 9 && bytes.getUint32(5, little) !== DEGREES) return null;
  return onGlobe(bytes.getFloat64(start, little), bytes.getFloat64(start + 8, little));
}

export function readPoint(value: unknown): Point | null {
  if (typeof value === "string") return fromEwkb(value);
  if (typeof value !== "object" || value === null) return null;
  const { type, coordinates } = value as { type?: unknown; coordinates?: unknown };
  return type === "Point" && Array.isArray(coordinates) ? onGlobe(coordinates[0], coordinates[1]) : null;
}
