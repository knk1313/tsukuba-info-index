import { describe, expect, it } from "vitest";
import { isImpossiblePath } from "./paths";

describe("paths that can never exist are answered with a real 404", () => {
  it("rejects detail ids that are not ten lowercase hex characters", () => {
    expect(isImpossiblePath("/facilities/doesnotexist")).toBe(true);
    expect(isImpossiblePath("/events/ABCDEF1234")).toBe(true);
    expect(isImpossiblePath("/spots/a272fb76a7/extra")).toBe(true);
  });

  it("lets well-formed detail ids through, even when the record may be gone", () => {
    expect(isImpossiblePath("/facilities/a272fb76a7")).toBe(false);
    expect(isImpossiblePath("/events/0123456789")).toBe(false);
  });

  it("rejects region pages for kinds that have no list", () => {
    expect(isImpossiblePath("/areas/tsukuba/workspaces")).toBe(true);
    expect(isImpossiblePath("/areas/tsukuba/events/kids/more")).toBe(true);
    expect(isImpossiblePath("/areas/Tsukuba")).toBe(true);
  });

  it("lets region pages and list pages through", () => {
    expect(isImpossiblePath("/areas/tsukuba")).toBe(false);
    expect(isImpossiblePath("/areas/tsukuba/facilities/library")).toBe(false);
    expect(isImpossiblePath("/events")).toBe(false);
    expect(isImpossiblePath("/admin/entities/a272fb76a7")).toBe(false);
  });
});
