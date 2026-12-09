import {
  DEFAULT_CAMERA,
  clampCamera,
  fitBounds,
  focusBounds,
  revealRect,
  zoomAt,
  type Camera,
  type Size,
} from "./camera";
import {
  canScrollToward,
  isNavigationKey,
  keyCommand,
  normalizeWheel,
  pinchCamera,
  touchEndIntent,
  touchStartIntent,
  wheelZoomFactor,
  type PinchPoint,
} from "./gestures";
import { loadCamera, saveCamera } from "./storage";

export const SURFACE_ATTR = "data-canvas-surface";
const SAVE_DELAY_MS = 300;
const SETTLE_FRAMES = 3;
const SETTLE_MAX_FRAMES = 90;

function isSurface(target: EventTarget | null): boolean {
  return target instanceof Element && target.hasAttribute(SURFACE_ATTR);
}

function canScrollNatively(target: EventTarget | null, stop: Element, dx: number, dy: number): boolean {
  let el = target instanceof Element ? target : null;
  while (el && el !== stop) {
    if (el instanceof HTMLElement) {
      const style = getComputedStyle(el);
      const metrics = {
        overflowX: style.overflowX,
        overflowY: style.overflowY,
        scrollLeft: el.scrollLeft,
        scrollTop: el.scrollTop,
        scrollWidth: el.scrollWidth,
        scrollHeight: el.scrollHeight,
        clientWidth: el.clientWidth,
        clientHeight: el.clientHeight,
      };
      if (canScrollToward(metrics, dx, dy)) return true;
    }
    el = el.parentElement;
  }
  return false;
}

function pinchPoint(a: Touch, b: Touch): PinchPoint {
  return {
    midX: (a.clientX + b.clientX) / 2,
    midY: (a.clientY + b.clientY) / 2,
    dist: Math.max(1, Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)),
  };
}

function findTouch(list: TouchList, id: number): Touch | null {
  for (let i = 0; i < list.length; i += 1) {
    if (list[i].identifier === id) return list[i];
  }
  return null;
}

interface MouseDrag {
  pointerId: number;
  startX: number;
  startY: number;
  camera: Camera;
}

type TouchGesture =
  | { mode: "pan"; id: number; startX: number; startY: number; camera: Camera }
  | { mode: "pinch"; ids: [number, number]; from: PinchPoint; camera: Camera };

export class CanvasController {
  private camera: Camera = DEFAULT_CAMERA;
  private viewportSize: Size = { w: 0, h: 0 };
  private worldSize: Size = { w: 0, h: 0 };
  private frame = 0;
  private settleFrame = 0;
  private saveTimer: ReturnType<typeof setTimeout> | undefined;
  private dirty = false;
  private drag: MouseDrag | null = null;
  private touch: TouchGesture | null = null;
  private interacted = false;
  private keyboardModality = false;
  private destroyed = false;
  private readonly cleanups: Array<() => void> = [];

  constructor(
    private readonly viewport: HTMLElement,
    private readonly world: HTMLElement,
    private readonly zoomOutput: HTMLElement | null,
  ) {}

  start(): void {
    const v = this.viewport;
    this.listen(v, "pointerdown", this.onPointerDown);
    this.listen(v, "pointermove", this.onPointerMove);
    this.listen(v, "pointerup", this.onPointerEnd);
    this.listen(v, "pointercancel", this.onPointerEnd);
    this.listen(v, "lostpointercapture", this.onPointerEnd);
    this.listen(v, "wheel", this.onWheel, { passive: false });
    this.listen(v, "touchstart", this.onTouchStart, { passive: false });
    this.listen(v, "touchmove", this.onTouchMove, { passive: false });
    this.listen(v, "touchend", this.onTouchEnd);
    this.listen(v, "touchcancel", this.onTouchEnd);
    this.listen(v, "keydown", this.onKeyDown);
    this.listen(v, "focusin", this.onFocusIn);
    this.listen(window, "keydown", this.onAnyKeyDown, { capture: true, passive: true });
    this.listen(window, "pointerdown", this.onAnyPointerDown, { capture: true, passive: true });
    this.listen(window, "blur", this.cancelGestures);
    this.listen(window, "pagehide", this.flushSave);
    this.listen(document, "visibilitychange", this.onVisibilityChange);

    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const el = entry.target as HTMLElement;
        const size = { w: el.offsetWidth, h: el.offsetHeight };
        if (el === this.viewport) this.viewportSize = size;
        else this.worldSize = size;
      }
      this.setCamera(this.camera, false);
    });
    observer.observe(this.viewport);
    observer.observe(this.world);
    this.cleanups.push(() => observer.disconnect());

    const stored = loadCamera();
    if (stored) {
      this.setCamera(stored, false);
    } else {
      this.setCamera(DEFAULT_CAMERA, false);
      this.fitWhenSettled();
    }
  }

  destroy(): void {
    this.destroyed = true;
    this.cancelGestures();
    cancelAnimationFrame(this.frame);
    cancelAnimationFrame(this.settleFrame);
    this.flushSave();
    for (const cleanup of this.cleanups.splice(0)) cleanup();
  }

  fitAll(): void {
    this.interacted = true;
    this.setCamera(fitBounds({ x: 0, y: 0, ...this.worldSize }, this.viewportSize));
  }

  reset(): void {
    this.interacted = true;
    this.setCamera(DEFAULT_CAMERA);
  }

  zoomBy(factor: number): void {
    this.interacted = true;
    const { w, h } = this.viewportSize;
    this.setCamera(zoomAt(this.camera, factor, w / 2, h / 2));
  }

  showElement(el: Element): void {
    this.interacted = true;
    const r = el.getBoundingClientRect();
    const wr = this.world.getBoundingClientRect();
    const z = this.camera.z;
    const bounds = { x: (r.left - wr.left) / z, y: (r.top - wr.top) / z, w: r.width / z, h: r.height / z };
    this.setCamera(focusBounds(this.camera, bounds, this.viewportSize));
  }

  private setCamera(next: Camera, persist = true): void {
    if (this.destroyed) return;
    this.camera = clampCamera(next, this.viewportSize, this.worldSize);
    if (!this.frame) this.frame = requestAnimationFrame(this.apply);
    if (persist) this.scheduleSave();
  }

  private readonly apply = (): void => {
    this.frame = 0;
    const { x, y, z } = this.camera;
    this.world.style.transform = `translate(${x}px, ${y}px) scale(${z})`;
    if (this.zoomOutput) this.zoomOutput.textContent = `${Math.round(z * 100)}%`;
  };

  private scheduleSave(): void {
    this.dirty = true;
    clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(this.flushSave, SAVE_DELAY_MS);
  }

  private readonly flushSave = (): void => {
    clearTimeout(this.saveTimer);
    this.saveTimer = undefined;
    if (!this.dirty) return;
    this.dirty = false;
    saveCamera(this.camera);
  };

  private fitWhenSettled(): void {
    const fonts = (document as Document & { fonts?: FontFaceSet }).fonts;
    const ready = fonts ? fonts.ready : Promise.resolve();
    ready.then(() => {
      if (this.destroyed) return;
      let last = "";
      let stable = 0;
      let frames = 0;
      const tick = () => {
        this.settleFrame = 0;
        if (this.destroyed || this.interacted) return;
        const key = `${this.worldSize.w}x${this.worldSize.h}`;
        stable = key === last && this.worldSize.w > 0 ? stable + 1 : 0;
        last = key;
        frames += 1;
        if (stable >= SETTLE_FRAMES || frames >= SETTLE_MAX_FRAMES) {
          this.setCamera(fitBounds({ x: 0, y: 0, ...this.worldSize }, this.viewportSize), false);
          return;
        }
        this.settleFrame = requestAnimationFrame(tick);
      };
      this.settleFrame = requestAnimationFrame(tick);
    });
  }

  private readonly onPointerDown = (e: PointerEvent): void => {
    if (e.pointerType === "touch") return;
    if (e.button !== 0 && e.button !== 1) return;
    if (!isSurface(e.target)) return;
    e.preventDefault();
    this.viewport.focus({ preventScroll: true });
    this.endDrag();
    try {
      this.viewport.setPointerCapture(e.pointerId);
    } catch {
      return;
    }
    this.interacted = true;
    this.drag = { pointerId: e.pointerId, startX: e.clientX, startY: e.clientY, camera: this.camera };
    this.viewport.classList.add("is-panning");
  };

  private readonly onPointerMove = (e: PointerEvent): void => {
    const d = this.drag;
    if (!d || e.pointerId !== d.pointerId) return;
    this.setCamera({ ...d.camera, x: d.camera.x + e.clientX - d.startX, y: d.camera.y + e.clientY - d.startY });
  };

  private readonly onPointerEnd = (e: PointerEvent): void => {
    if (this.drag && e.pointerId === this.drag.pointerId) this.endDrag();
  };

  private endDrag(): void {
    const d = this.drag;
    if (!d) return;
    this.drag = null;
    if (this.viewport.hasPointerCapture(d.pointerId)) {
      this.viewport.releasePointerCapture(d.pointerId);
    }
    this.viewport.classList.remove("is-panning");
  }

  private readonly onWheel = (e: WheelEvent): void => {
    const { dx, dy } = normalizeWheel(e, this.viewportSize.h);
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      this.interacted = true;
      const r = this.viewport.getBoundingClientRect();
      this.setCamera(zoomAt(this.camera, wheelZoomFactor(dy), e.clientX - r.left, e.clientY - r.top));
      return;
    }
    if (canScrollNatively(e.target, this.viewport, dx, dy)) return;
    e.preventDefault();
    this.interacted = true;
    this.setCamera({ ...this.camera, x: this.camera.x - dx, y: this.camera.y - dy });
  };

  private readonly onTouchStart = (e: TouchEvent): void => {
    const intent = touchStartIntent(e.touches.length, isSurface(e.target));
    if (intent === "pinch") {
      this.startPinch(e.touches[0], e.touches[1]);
      if (e.cancelable) e.preventDefault();
    } else if (intent === "pan") {
      this.startTouchPan(e.touches[0]);
    }
  };

  private readonly onTouchMove = (e: TouchEvent): void => {
    const g = this.touch;
    if (!g) return;
    if (e.cancelable) e.preventDefault();
    if (g.mode === "pan") {
      const t = findTouch(e.touches, g.id);
      if (!t) return;
      this.setCamera({ ...g.camera, x: g.camera.x + t.clientX - g.startX, y: g.camera.y + t.clientY - g.startY });
      return;
    }
    const a = findTouch(e.touches, g.ids[0]);
    const b = findTouch(e.touches, g.ids[1]);
    if (!a || !b) return;
    this.setCamera(pinchCamera(g.camera, g.from, pinchPoint(a, b)));
  };

  private readonly onTouchEnd = (e: TouchEvent): void => {
    if (!this.touch) return;
    const intent = touchEndIntent(e.type, e.touches.length);
    if (intent === "end") this.touch = null;
    else if (intent === "pan") this.startTouchPan(e.touches[0]);
    else this.startPinch(e.touches[0], e.touches[1]);
  };

  private startTouchPan(t: Touch): void {
    this.interacted = true;
    this.touch = { mode: "pan", id: t.identifier, startX: t.clientX, startY: t.clientY, camera: this.camera };
  }

  private startPinch(a: Touch, b: Touch): void {
    this.interacted = true;
    this.endDrag();
    this.touch = { mode: "pinch", ids: [a.identifier, b.identifier], from: pinchPoint(a, b), camera: this.camera };
  }

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    if (e.target !== this.viewport) return;
    const command = keyCommand(e);
    if (!command) return;
    e.preventDefault();
    this.interacted = true;
    const c = this.camera;
    if (command.type === "pan") this.setCamera({ ...c, x: c.x + command.dx, y: c.y + command.dy });
    else if (command.type === "zoom") this.zoomBy(command.factor);
    else if (command.type === "fit") this.fitAll();
    else this.reset();
  };

  private readonly onAnyKeyDown = (e: KeyboardEvent): void => {
    if (isNavigationKey(e.key)) this.keyboardModality = true;
  };

  private readonly onAnyPointerDown = (): void => {
    this.keyboardModality = false;
  };

  private readonly onFocusIn = (e: FocusEvent): void => {
    if (!this.keyboardModality || !(e.target instanceof Element) || e.target === this.viewport) return;
    const r = e.target.getBoundingClientRect();
    const vr = this.viewport.getBoundingClientRect();
    const rect = { x: r.left - vr.left, y: r.top - vr.top, w: r.width, h: r.height };
    const next = revealRect(this.camera, rect, this.viewportSize);
    if (next !== this.camera) this.setCamera(next);
  };

  private readonly onVisibilityChange = (): void => {
    if (document.visibilityState === "hidden") {
      this.cancelGestures();
      this.flushSave();
    }
  };

  private readonly cancelGestures = (): void => {
    this.endDrag();
    this.touch = null;
  };

  private listen<E extends Event>(
    target: EventTarget,
    type: string,
    handler: (e: E) => void,
    options?: AddEventListenerOptions,
  ): void {
    const fn = handler as unknown as EventListener;
    target.addEventListener(type, fn, options);
    this.cleanups.push(() => target.removeEventListener(type, fn, options));
  }
}
