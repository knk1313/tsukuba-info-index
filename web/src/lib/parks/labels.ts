export const NAME_WIDTH = 160;

const PIN_WIDTH = 32;
const LETTER = 12;
const PADDING = 8;
const PIN_RADIUS = 14;
const NAME_TOP = 11;
const NAME_HEIGHT = 20;
const STATION_NAME_TOP = 36;
const STATION_NAME_PADDING = 12;
const STATION_RADIUS = 9;

interface NamedPin {
  id: string;
  x: number;
  y: number;
  name: string | null;
}

interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

const overlaps = (a: Box, b: Box) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

function nameBox({ x, y }: NamedPin, name: string): Box {
  const half = Math.min(NAME_WIDTH, name.length * LETTER + PADDING) / 2;
  return { left: x - half, right: x + half, top: y + NAME_TOP, bottom: y + NAME_TOP + NAME_HEIGHT };
}

export function stationBox({ x, y, name }: { x: number; y: number; name: string }): Box {
  const half = (name.length * LETTER + STATION_NAME_PADDING) / 2;
  return { left: x - half, right: x + half, top: y - STATION_NAME_TOP, bottom: y + STATION_RADIUS };
}

export function namesWithRoom(pins: readonly NamedPin[], kept: readonly Box[] = []): Set<string> {
  const taken = [
    ...kept.map((box, i) => ({ id: `kept-${i}`, box })),
    ...pins.map(({ id, x, y }) => ({ id, box: { left: x - PIN_RADIUS, right: x + PIN_RADIUS, top: y - PIN_RADIUS, bottom: y + PIN_RADIUS } })),
  ];
  const named = new Set<string>();
  for (const pin of pins) {
    if (!pin.name) continue;
    const box = nameBox(pin, pin.name);
    if (taken.some((other) => other.id !== pin.id && overlaps(box, other.box))) continue;
    named.add(pin.id);
    taken.push({ id: `name-${pin.id}`, box });
  }
  return named;
}

export function besideEachOther<T extends { x: number; y: number }>(pins: readonly T[]): T[] {
  const seen = new Map<string, number>();
  return pins.map((pin) => {
    const place = `${pin.x},${pin.y}`;
    const before = seen.get(place) ?? 0;
    seen.set(place, before + 1);
    return { ...pin, x: pin.x + before * PIN_WIDTH };
  });
}
