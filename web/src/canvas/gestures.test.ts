import { describe, expect, it } from "vitest";
import {
  KEY_PAN_STEP,
  KEY_PAN_STEP_FAST,
  KEY_ZOOM_STEP,
  LINE_HEIGHT_PX,
  WHEEL_ZOOM_LIMIT,
  canScrollToward,
  isNavigationKey,
  keyCommand,
  normalizeWheel,
  pinchCamera,
  touchEndIntent,
  touchStartIntent,
  wheelZoomFactor,
  type ScrollMetrics,
} from "./gestures";

const key = (k: string, extra: Partial<Parameters<typeof keyCommand>[0]> = {}) => ({
  key: k,
  code: "",
  shiftKey: false,
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  ...extra,
});

describe("wheel input", () => {
  it("keeps pixel deltas as they are", () => {
    expect(normalizeWheel({ deltaX: 3, deltaY: 7, deltaMode: 0, shiftKey: false }, 800)).toEqual({ dx: 3, dy: 7 });
  });

  it("converts line deltas to pixels using a 16px line", () => {
    expect(LINE_HEIGHT_PX).toBe(16);
    expect(normalizeWheel({ deltaX: 0, deltaY: 3, deltaMode: 1, shiftKey: false }, 800)).toEqual({ dx: 0, dy: 48 });
  });

  it("converts page deltas to the viewport height", () => {
    expect(normalizeWheel({ deltaX: 0, deltaY: 1, deltaMode: 2, shiftKey: false }, 800)).toEqual({ dx: 0, dy: 800 });
  });

  it("turns vertical scrolling into horizontal scrolling while Shift is held", () => {
    expect(normalizeWheel({ deltaX: 0, deltaY: 40, deltaMode: 0, shiftKey: true }, 800)).toEqual({ dx: 40, dy: 0 });
  });

  it("leaves a horizontal delta alone when Shift is held, since some browsers already swap it", () => {
    expect(normalizeWheel({ deltaX: 40, deltaY: 0, deltaMode: 0, shiftKey: true }, 800)).toEqual({ dx: 40, dy: 0 });
  });

  it("zooms in when the wheel moves up and out when it moves down", () => {
    expect(wheelZoomFactor(-10)).toBeGreaterThan(1);
    expect(wheelZoomFactor(10)).toBeLessThan(1);
    expect(wheelZoomFactor(0)).toBe(1);
  });

  it("caps one wheel event so a mouse notch cannot jump the zoom", () => {
    expect(wheelZoomFactor(1000)).toBe(wheelZoomFactor(WHEEL_ZOOM_LIMIT));
    expect(wheelZoomFactor(-1000)).toBe(wheelZoomFactor(-WHEEL_ZOOM_LIMIT));
  });
});

describe("keyboard commands on the canvas shell", () => {
  it("moves the view toward the arrow, so the camera offset moves the other way", () => {
    expect(keyCommand(key("ArrowLeft"))).toEqual({ type: "pan", dx: KEY_PAN_STEP, dy: 0 });
    expect(keyCommand(key("ArrowRight"))).toEqual({ type: "pan", dx: -KEY_PAN_STEP, dy: 0 });
    expect(keyCommand(key("ArrowUp"))).toEqual({ type: "pan", dx: 0, dy: KEY_PAN_STEP });
    expect(keyCommand(key("ArrowDown"))).toEqual({ type: "pan", dx: 0, dy: -KEY_PAN_STEP });
  });

  it("pans four times as far while Shift is held", () => {
    expect(KEY_PAN_STEP_FAST).toBe(KEY_PAN_STEP * 4);
    expect(keyCommand(key("ArrowDown", { shiftKey: true }))).toEqual({ type: "pan", dx: 0, dy: -KEY_PAN_STEP_FAST });
  });

  it("zooms with + or = and with - or _", () => {
    for (const k of ["+", "="]) expect(keyCommand(key(k))).toEqual({ type: "zoom", factor: KEY_ZOOM_STEP });
    for (const k of ["-", "_"]) expect(keyCommand(key(k))).toEqual({ type: "zoom", factor: 1 / KEY_ZOOM_STEP });
  });

  it("fits with Shift+1 and resets with Shift+0 using the physical key, whatever the layout prints", () => {
    expect(keyCommand(key("!", { code: "Digit1", shiftKey: true }))).toEqual({ type: "fit" });
    expect(keyCommand(key("=", { code: "Digit0", shiftKey: true }))).toEqual({ type: "reset" });
    expect(keyCommand(key("1", { code: "Digit1" }))).toBeNull();
  });

  it("leaves Ctrl, Cmd and Alt combinations to the browser, so page zoom and shortcuts still work", () => {
    expect(keyCommand(key("+", { ctrlKey: true }))).toBeNull();
    expect(keyCommand(key("ArrowLeft", { metaKey: true }))).toBeNull();
    expect(keyCommand(key("ArrowLeft", { altKey: true }))).toBeNull();
  });

  it("ignores Space, Escape and letters, which the canvas does not use", () => {
    expect(keyCommand(key(" "))).toBeNull();
    expect(keyCommand(key("Escape"))).toBeNull();
    expect(keyCommand(key("f"))).toBeNull();
  });

  it("treats Tab, arrows, Home and End as keyboard navigation for revealing focus", () => {
    for (const k of ["Tab", "ArrowUp", "Home", "End"]) expect(isNavigationKey(k)).toBe(true);
    for (const k of ["Enter", " ", "a", "Escape"]) expect(isNavigationKey(k)).toBe(false);
  });
});

describe("touch gestures", () => {
  it("pinches with two or more fingers wherever they land", () => {
    expect(touchStartIntent(2, false)).toBe("pinch");
    expect(touchStartIntent(3, true)).toBe("pinch");
  });

  it("pans with one finger only when it lands on empty canvas space", () => {
    expect(touchStartIntent(1, true)).toBe("pan");
    expect(touchStartIntent(1, false)).toBeNull();
  });

  it("rebases on the fingers that remain when one lifts, and ends on cancel", () => {
    expect(touchEndIntent("touchend", 0)).toBe("end");
    expect(touchEndIntent("touchend", 1)).toBe("pan");
    expect(touchEndIntent("touchend", 2)).toBe("pinch");
    expect(touchEndIntent("touchcancel", 2)).toBe("end");
  });

  it("zooms by the change in finger distance and keeps the world point under the midpoint", () => {
    const start = { x: 100, y: 50, z: 1 };
    const next = pinchCamera(start, { midX: 300, midY: 200, dist: 100 }, { midX: 300, midY: 200, dist: 150 });
    expect(next.z).toBe(1.5);
    expect((300 - next.x) / next.z).toBeCloseTo((300 - start.x) / start.z);
    expect((200 - next.y) / next.z).toBeCloseTo((200 - start.y) / start.z);
  });

  it("follows the midpoint while pinching", () => {
    const start = { x: 0, y: 0, z: 1 };
    const next = pinchCamera(start, { midX: 100, midY: 100, dist: 100 }, { midX: 130, midY: 90, dist: 100 });
    expect(next).toEqual({ x: 30, y: -10, z: 1 });
  });

  it("stops at the zoom limits while pinching", () => {
    const next = pinchCamera({ x: 0, y: 0, z: 2 }, { midX: 0, midY: 0, dist: 10 }, { midX: 0, midY: 0, dist: 1000 });
    expect(next.z).toBe(3);
  });
});

describe("nested scrolling", () => {
  const box = (over: Partial<ScrollMetrics>): ScrollMetrics => ({
    overflowX: "visible",
    overflowY: "visible",
    scrollLeft: 0,
    scrollTop: 0,
    scrollWidth: 100,
    scrollHeight: 100,
    clientWidth: 100,
    clientHeight: 100,
    ...over,
  });

  it("lets a scrollable element take the wheel while it can still scroll that way", () => {
    const list = box({ overflowY: "auto", scrollHeight: 300, scrollTop: 50 });
    expect(canScrollToward(list, 0, 10)).toBe(true);
    expect(canScrollToward(list, 0, -10)).toBe(true);
  });

  it("hands the wheel back to the canvas at the end of the scroll range", () => {
    expect(canScrollToward(box({ overflowY: "auto", scrollHeight: 300, scrollTop: 200 }), 0, 10)).toBe(false);
    expect(canScrollToward(box({ overflowY: "scroll", scrollHeight: 300, scrollTop: 0 }), 0, -10)).toBe(false);
  });

  it("checks the horizontal axis separately", () => {
    const row = box({ overflowX: "auto", scrollWidth: 400 });
    expect(canScrollToward(row, 10, 0)).toBe(true);
    expect(canScrollToward(row, -10, 0)).toBe(false);
    expect(canScrollToward(row, 0, 10)).toBe(false);
  });

  it("ignores content that overflows but is not scrollable", () => {
    expect(canScrollToward(box({ overflowY: "hidden", scrollHeight: 300 }), 0, 10)).toBe(false);
    expect(canScrollToward(box({ overflowY: "visible", scrollHeight: 300 }), 0, 10)).toBe(false);
  });

  it("ignores scrollable elements without overflow", () => {
    expect(canScrollToward(box({ overflowY: "auto" }), 0, 10)).toBe(false);
  });
});
