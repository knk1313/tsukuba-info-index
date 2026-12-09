import { describe, expect, it } from "vitest";
import { resolveDatePreset, tokyoToday } from "./dates";

const at = (iso: string) => new Date(iso);

describe("date presets in Japan time", () => {
  it("uses the Tokyo calendar day even when UTC is still on the previous day", () => {
    expect(tokyoToday(at("2026-12-09T16:30:00Z"))).toBe("2026-12-10");
  });

  it("treats today as a single day", () => {
    expect(resolveDatePreset("today", at("2026-12-09T03:00:00Z"))).toEqual({ from: "2026-12-09", to: "2026-12-09" });
  });

  it("points a weekday to the coming Saturday and Sunday", () => {
    expect(resolveDatePreset("weekend", at("2026-12-09T03:00:00Z"))).toEqual({ from: "2026-12-12", to: "2026-12-13" });
  });

  it("keeps Saturday and Sunday when it is already Saturday", () => {
    expect(resolveDatePreset("weekend", at("2026-12-12T03:00:00Z"))).toEqual({ from: "2026-12-12", to: "2026-12-13" });
  });

  it("keeps only the remaining Sunday late on Sunday night in Japan", () => {
    expect(resolveDatePreset("weekend", at("2026-12-13T14:59:00Z"))).toEqual({ from: "2026-12-13", to: "2026-12-13" });
  });

  it("moves to the next weekend early on Monday morning in Japan", () => {
    expect(resolveDatePreset("weekend", at("2026-12-13T15:01:00Z"))).toEqual({ from: "2026-12-19", to: "2026-12-20" });
  });

  it("runs this month from today to its last day, across leap years", () => {
    expect(resolveDatePreset("month", at("2028-02-10T03:00:00Z"))).toEqual({ from: "2028-02-10", to: "2028-02-29" });
  });
});
