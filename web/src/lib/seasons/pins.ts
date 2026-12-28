export interface Pin {
  id: string;
  x: number;
  y: number;
}

export function groupPins<T extends Pin>(pins: readonly T[], distance: number): T[][] {
  const groups: T[][] = [];
  for (const pin of pins) {
    const near = groups.find(([first]) => Math.hypot(first.x - pin.x, first.y - pin.y) < distance);
    if (near) near.push(pin);
    else groups.push([pin]);
  }
  return groups;
}

export function backgroundMissing({ loaded, failed }: { loaded: number; failed: number }): boolean {
  return failed > 0 && failed >= loaded;
}
