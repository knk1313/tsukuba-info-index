export interface Camera {
  x: number;
  y: number;
  z: number;
}

export interface Size {
  w: number;
  h: number;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const MIN_ZOOM = 0.1;
export const MAX_ZOOM = 3;
export const MAX_OFFSET = 1_000_000;
export const KEEP_VISIBLE = 80;

export const DEFAULT_CAMERA: Camera = { x: 48, y: 64, z: 1 };

export function isValidCamera(value: unknown): value is Camera {
  if (typeof value !== "object" || value === null) return false;
  const { x, y, z } = value as Record<string, unknown>;
  return (
    typeof x === "number" &&
    typeof y === "number" &&
    typeof z === "number" &&
    Number.isFinite(x) &&
    Number.isFinite(y) &&
    Number.isFinite(z) &&
    Math.abs(x) <= MAX_OFFSET &&
    Math.abs(y) <= MAX_OFFSET &&
    z >= MIN_ZOOM &&
    z <= MAX_ZOOM
  );
}

export function clampZoom(z: number): number {
  if (!Number.isFinite(z)) return DEFAULT_CAMERA.z;
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z));
}

function clamp(value: number, min: number, max: number): number {
  return min > max ? (min + max) / 2 : Math.min(max, Math.max(min, value));
}

export function clampCamera(camera: Camera, viewport: Size, world: Size): Camera {
  const z = clampZoom(camera.z);
  let x = Number.isFinite(camera.x) ? camera.x : DEFAULT_CAMERA.x;
  let y = Number.isFinite(camera.y) ? camera.y : DEFAULT_CAMERA.y;
  x = clamp(x, -MAX_OFFSET, MAX_OFFSET);
  y = clamp(y, -MAX_OFFSET, MAX_OFFSET);
  if (viewport.w > 0 && world.w > 0) {
    const keep = Math.min(KEEP_VISIBLE, viewport.w / 2, world.w * z);
    x = clamp(x, keep - world.w * z, viewport.w - keep);
  }
  if (viewport.h > 0 && world.h > 0) {
    const keep = Math.min(KEEP_VISIBLE, viewport.h / 2, world.h * z);
    y = clamp(y, keep - world.h * z, viewport.h - keep);
  }
  return { x, y, z };
}

export function zoomAt(camera: Camera, factor: number, px: number, py: number): Camera {
  const z = clampZoom(camera.z * factor);
  const ratio = z / camera.z;
  return { x: px - (px - camera.x) * ratio, y: py - (py - camera.y) * ratio, z };
}

export function fitBounds(bounds: Rect, viewport: Size, padding = 48): Camera {
  if (bounds.w <= 0 || bounds.h <= 0 || viewport.w <= 0 || viewport.h <= 0) {
    return DEFAULT_CAMERA;
  }
  const availW = Math.max(1, viewport.w - padding * 2);
  const availH = Math.max(1, viewport.h - padding * 2);
  const z = clampZoom(Math.min(availW / bounds.w, availH / bounds.h, 1));
  return {
    x: (viewport.w - bounds.w * z) / 2 - bounds.x * z,
    y: (viewport.h - bounds.h * z) / 2 - bounds.y * z,
    z,
  };
}

export function focusBounds(camera: Camera, bounds: Rect, viewport: Size, padding = 48): Camera {
  const fitZ = Math.min(
    (viewport.w - padding * 2) / bounds.w,
    (viewport.h - padding * 2) / bounds.h,
  );
  const z = clampZoom(Math.min(camera.z, Math.max(fitZ, MIN_ZOOM)));
  return {
    x: (viewport.w - bounds.w * z) / 2 - bounds.x * z,
    y: padding - bounds.y * z,
    z,
  };
}

export function revealRect(camera: Camera, rect: Rect, viewport: Size, margin = 32): Camera {
  let dx = 0;
  let dy = 0;
  const left = margin;
  const top = margin;
  const right = viewport.w - margin;
  const bottom = viewport.h - margin;
  if (rect.w > right - left || rect.x < left) dx = left - rect.x;
  else if (rect.x + rect.w > right) dx = right - (rect.x + rect.w);
  if (rect.h > bottom - top || rect.y < top) dy = top - rect.y;
  else if (rect.y + rect.h > bottom) dy = bottom - (rect.y + rect.h);
  if (dx === 0 && dy === 0) return camera;
  return { x: camera.x + dx, y: camera.y + dy, z: camera.z };
}
