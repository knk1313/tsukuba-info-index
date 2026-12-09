import { describe, expect, it } from "vitest";
import {
  DEFAULT_CAMERA,
  KEEP_VISIBLE,
  MAX_OFFSET,
  MAX_ZOOM,
  MIN_ZOOM,
  clampCamera,
  fitBounds,
  focusBounds,
  isValidCamera,
  revealRect,
  zoomAt,
} from "./camera";
import { MAX_STORED_LENGTH, STORAGE_KEY, STORAGE_VERSION, loadCamera, parseStoredCamera, saveCamera, serializeCamera } from "./storage";

const viewport = { w: 1000, h: 800 };
const world = { w: 2000, h: 3000 };

describe("camera", () => {
  it("clamps zoom and non-finite values", () => {
    expect(clampCamera({ x: NaN, y: Infinity, z: 99 }, { w: 0, h: 0 }, { w: 0, h: 0 })).toEqual({
      x: DEFAULT_CAMERA.x,
      y: DEFAULT_CAMERA.y,
      z: MAX_ZOOM,
    });
    expect(clampCamera({ x: 0, y: 0, z: 0 }, viewport, world).z).toBe(MIN_ZOOM);
  });

  it("keeps part of the world on screen", () => {
    const far = clampCamera({ x: -99999, y: 99999, z: 1 }, viewport, world);
    expect(far.x + world.w).toBeGreaterThan(0);
    expect(far.y).toBeLessThan(viewport.h);
  });

  it("only range-checks the offset while a size is still unknown", () => {
    expect(clampCamera({ x: -5000, y: 7000, z: 1 }, { w: 0, h: 0 }, world)).toEqual({ x: -5000, y: 7000, z: 1 });
    expect(clampCamera({ x: -5e9, y: 5e9, z: 1 }, { w: 0, h: 0 }, { w: 0, h: 0 })).toEqual({ x: -MAX_OFFSET, y: MAX_OFFSET, z: 1 });
  });

  it("keeps at least KEEP_VISIBLE pixels of the world on screen", () => {
    const left = clampCamera({ x: -99999, y: 0, z: 1 }, viewport, world);
    expect(left.x + world.w).toBe(KEEP_VISIBLE);
    const right = clampCamera({ x: 99999, y: 0, z: 1 }, viewport, world);
    expect(viewport.w - right.x).toBe(KEEP_VISIBLE);
  });

  it("rejects cameras out of range or with missing fields", () => {
    expect(isValidCamera({ x: 0, y: 0, z: MAX_ZOOM + 0.1 })).toBe(false);
    expect(isValidCamera({ x: MAX_OFFSET + 1, y: 0, z: 1 })).toBe(false);
    expect(isValidCamera({ x: 0, y: 0 })).toBe(false);
    expect(isValidCamera("0,0,1")).toBe(false);
  });

  it("moves a group to the top of the view without zooming in", () => {
    const next = focusBounds({ x: 0, y: 0, z: 0.5 }, { x: 100, y: 2000, w: 400, h: 300 }, viewport);
    expect(next.z).toBe(0.5);
    expect(next.y + 2000 * next.z).toBe(48);
    expect(next.x + (100 + 200) * next.z).toBe(viewport.w / 2);
  });

  it("zooms out to fit a group taller than the view", () => {
    const next = focusBounds({ x: 0, y: 0, z: 1 }, { x: 0, y: 0, w: 400, h: 2000 }, viewport);
    expect(next.z).toBeCloseTo((800 - 96) / 2000);
  });

  it("falls back to the default camera when there is nothing to fit", () => {
    expect(fitBounds({ x: 0, y: 0, w: 0, h: 0 }, viewport)).toBe(DEFAULT_CAMERA);
  });

  it("zooms around the given point", () => {
    const next = zoomAt({ x: 0, y: 0, z: 1 }, 2, 100, 100);
    expect(next).toEqual({ x: -100, y: -100, z: 2 });
  });

  it("fits bounds without zooming past 100%", () => {
    const fit = fitBounds({ x: 0, y: 0, ...world }, viewport);
    expect(fit.z).toBeCloseTo((800 - 96) / 3000);
    expect(fitBounds({ x: 0, y: 0, w: 10, h: 10 }, viewport).z).toBe(1);
  });

  it("aligns a rect larger than the view to its top-left", () => {
    const next = revealRect({ x: 0, y: 0, z: 1 }, { x: 300, y: 300, w: 2000, h: 2000 }, viewport);
    expect(next).toEqual({ x: -268, y: -268, z: 1 });
  });

  it("reveals an off-screen rect by the least movement", () => {
    const cam = { x: 0, y: 0, z: 1 };
    expect(revealRect(cam, { x: 100, y: 100, w: 50, h: 20 }, viewport)).toBe(cam);
    expect(revealRect(cam, { x: 100, y: 900, w: 50, h: 20 }, viewport)).toEqual({ x: 0, y: -152, z: 1 });
  });
});

describe("camera storage", () => {
  it("round-trips the current format", () => {
    const result = parseStoredCamera(serializeCamera({ x: 10.04, y: -5, z: 0.5 }));
    expect(result).toEqual({ kind: "ok", camera: { x: 10, y: -5, z: 0.5 } });
  });

  it("stores only a version number and the camera, nothing about groups or history", () => {
    const stored = JSON.parse(serializeCamera({ x: 1, y: 2, z: 1 }));
    expect(Object.keys(stored).sort()).toEqual(["camera", "v"]);
    expect(Object.keys(stored.camera).sort()).toEqual(["x", "y", "z"]);
  });

  it("treats version 1 as the only known format, so there is nothing older to migrate", () => {
    expect(STORAGE_VERSION).toBe(1);
  });

  it("discards malformed, oversized and unknown data", () => {
    expect(parseStoredCamera("{not json").kind).toBe("discard");
    expect(parseStoredCamera("x".repeat(MAX_STORED_LENGTH + 1)).kind).toBe("discard");
    expect(parseStoredCamera(JSON.stringify({ v: 99, camera: { x: 0, y: 0, z: 1 } })).kind).toBe("discard");
    expect(parseStoredCamera(JSON.stringify({ v: 1, camera: { x: 0, y: 0, z: 50 } })).kind).toBe("discard");
    expect(parseStoredCamera(JSON.stringify({ groups: [], history: [] })).kind).toBe("discard");
    expect(parseStoredCamera(null).kind).toBe("empty");
  });

  it("falls back to defaults when discarded data cannot be removed", () => {
    const storage = {
      getItem: () => "{bad",
      removeItem: () => {
        throw new DOMException("blocked", "SecurityError");
      },
    } as unknown as Storage;
    expect(loadCamera(storage)).toBeNull();
  });

  it("falls back to defaults when reading storage throws", () => {
    const storage = {
      getItem: () => {
        throw new DOMException("blocked", "SecurityError");
      },
    } as unknown as Storage;
    expect(loadCamera(storage)).toBeNull();
  });

  it("removes discarded data and survives storage errors", () => {
    const data = new Map<string, string>([[STORAGE_KEY, "{bad"]]);
    const storage = {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: () => {
        throw new DOMException("full", "QuotaExceededError");
      },
      removeItem: (k: string) => void data.delete(k),
    } as unknown as Storage;
    expect(loadCamera(storage)).toBeNull();
    expect(data.has(STORAGE_KEY)).toBe(false);
    expect(saveCamera({ x: 0, y: 0, z: 1 }, storage)).toBe(false);
    expect(loadCamera(null)).toBeNull();
    expect(isValidCamera({ x: 1, y: 2, z: 1 })).toBe(true);
  });
});
