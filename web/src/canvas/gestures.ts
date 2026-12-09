import { clampZoom, type Camera } from "./camera";

export const LINE_HEIGHT_PX = 16;
export const WHEEL_ZOOM_LIMIT = 50;
export const WHEEL_ZOOM_RATE = 0.01;
export const KEY_PAN_STEP = 80;
export const KEY_PAN_STEP_FAST = KEY_PAN_STEP * 4;
export const KEY_ZOOM_STEP = 1.2;

export interface WheelInput {
  deltaX: number;
  deltaY: number;
  deltaMode: number;
  shiftKey: boolean;
}

export function normalizeWheel(e: WheelInput, pageHeight: number): { dx: number; dy: number } {
  const unit = e.deltaMode === 1 ? LINE_HEIGHT_PX : e.deltaMode === 2 ? pageHeight : 1;
  const dx = e.deltaX * unit;
  const dy = e.deltaY * unit;
  return e.shiftKey && dx === 0 ? { dx: dy, dy: 0 } : { dx, dy };
}

export function wheelZoomFactor(dy: number): number {
  const step = Math.max(-WHEEL_ZOOM_LIMIT, Math.min(WHEEL_ZOOM_LIMIT, dy));
  return Math.exp(-step * WHEEL_ZOOM_RATE);
}

export interface KeyInput {
  key: string;
  code: string;
  shiftKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
}

export type KeyCommand =
  | { type: "pan"; dx: number; dy: number }
  | { type: "zoom"; factor: number }
  | { type: "fit" }
  | { type: "reset" };

export function keyCommand(e: KeyInput): KeyCommand | null {
  if (e.ctrlKey || e.metaKey || e.altKey) return null;
  const step = e.shiftKey ? KEY_PAN_STEP_FAST : KEY_PAN_STEP;
  switch (e.key) {
    case "ArrowLeft":
      return { type: "pan", dx: step, dy: 0 };
    case "ArrowRight":
      return { type: "pan", dx: -step, dy: 0 };
    case "ArrowUp":
      return { type: "pan", dx: 0, dy: step };
    case "ArrowDown":
      return { type: "pan", dx: 0, dy: -step };
    case "+":
    case "=":
      if (!(e.shiftKey && e.code === "Digit0")) return { type: "zoom", factor: KEY_ZOOM_STEP };
      break;
    case "-":
    case "_":
      return { type: "zoom", factor: 1 / KEY_ZOOM_STEP };
  }
  if (e.shiftKey && e.code === "Digit1") return { type: "fit" };
  if (e.shiftKey && e.code === "Digit0") return { type: "reset" };
  return null;
}

export function isNavigationKey(key: string): boolean {
  return key === "Tab" || key.startsWith("Arrow") || key === "Home" || key === "End";
}

export function touchStartIntent(touchCount: number, onSurface: boolean): "pinch" | "pan" | null {
  if (touchCount >= 2) return "pinch";
  if (touchCount === 1 && onSurface) return "pan";
  return null;
}

export function touchEndIntent(type: string, remaining: number): "end" | "pan" | "pinch" {
  if (type === "touchcancel" || remaining === 0) return "end";
  return remaining === 1 ? "pan" : "pinch";
}

export interface PinchPoint {
  midX: number;
  midY: number;
  dist: number;
}

export function pinchCamera(start: Camera, from: PinchPoint, to: PinchPoint): Camera {
  const z = clampZoom(start.z * (to.dist / from.dist));
  const anchorX = (from.midX - start.x) / start.z;
  const anchorY = (from.midY - start.y) / start.z;
  return { x: to.midX - anchorX * z, y: to.midY - anchorY * z, z };
}

export interface ScrollMetrics {
  overflowX: string;
  overflowY: string;
  scrollLeft: number;
  scrollTop: number;
  scrollWidth: number;
  scrollHeight: number;
  clientWidth: number;
  clientHeight: number;
}

const SCROLLABLE = /(auto|scroll)/;

export function canScrollToward(m: ScrollMetrics, dx: number, dy: number): boolean {
  if (dy !== 0 && SCROLLABLE.test(m.overflowY) && m.scrollHeight > m.clientHeight) {
    if (dy > 0 ? m.scrollTop + m.clientHeight < m.scrollHeight - 1 : m.scrollTop > 0) return true;
  }
  if (dx !== 0 && SCROLLABLE.test(m.overflowX) && m.scrollWidth > m.clientWidth) {
    if (dx > 0 ? m.scrollLeft + m.clientWidth < m.scrollWidth - 1 : m.scrollLeft > 0) return true;
  }
  return false;
}
