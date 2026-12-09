import { describe, expect, it } from "vitest";
import { MENU_EDGE, MENU_GAP, menuPosition } from "./menuPosition";

const viewport = { w: 1000, h: 800 };
const size = { w: 200, h: 150 };
const anchor = (left: number, top: number) => ({ left, top, right: left + 32, bottom: top + 32 });

describe("menu position", () => {
  it("opens below the trigger, aligned to its start edge, with a gap", () => {
    expect(menuPosition(anchor(100, 100), size, "bottom-start", viewport)).toEqual({ top: 132 + MENU_GAP, left: 100 });
  });

  it("aligns the menu's end edge with the trigger's end edge", () => {
    expect(menuPosition(anchor(500, 100), size, "bottom-end", viewport)).toEqual({ top: 138, left: 532 - 200 });
  });

  it("opens above the trigger for top placements", () => {
    expect(menuPosition(anchor(100, 400), size, "top-start", viewport)).toEqual({ top: 400 - MENU_GAP - 150, left: 100 });
  });

  it("flips above when there is no room below and there is room above", () => {
    expect(menuPosition(anchor(100, 700), size, "bottom-start", viewport).top).toBe(700 - MENU_GAP - 150);
  });

  it("flips below when there is no room above and there is room below", () => {
    expect(menuPosition(anchor(100, 20), size, "top-start", viewport).top).toBe(52 + MENU_GAP);
  });

  it("stays on the preferred side when neither side has room", () => {
    const tall = { w: 200, h: 790 };
    expect(menuPosition(anchor(100, 400), tall, "bottom-start", viewport).top).toBe(432 + MENU_GAP);
  });

  it("keeps the menu inside the viewport edges horizontally", () => {
    expect(menuPosition(anchor(950, 100), size, "bottom-start", viewport).left).toBe(1000 - 200 - MENU_EDGE);
    expect(menuPosition(anchor(0, 100), size, "bottom-end", viewport).left).toBe(MENU_EDGE);
  });

  it("rounds to whole pixels so text stays sharp", () => {
    const pos = menuPosition({ left: 10.4, top: 10.6, right: 42.4, bottom: 42.6 }, size, "bottom-start", viewport);
    expect(Number.isInteger(pos.top) && Number.isInteger(pos.left)).toBe(true);
  });
});
