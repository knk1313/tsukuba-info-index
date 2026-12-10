import { describe, expect, it } from "vitest";
import source from "./page.tsx?raw";

const width = (key: string) => new RegExp(`key: "${key}"[^\\n]*width: "([^"]+)"`).exec(source)?.[1];

describe("duplicate candidate list", () => {
  it("gives data A and data B the same width, so the two names line up for comparison", () => {
    expect(width("a")).toBeDefined();
    expect(width("a")).toBe(width("b"));
  });

  it("keeps the kind on one line, as 公園・スポット is the longest label, even when the table is narrow", () => {
    expect(width("kind")).toBe("8em");
    expect(source).toMatch(/key: "kind"[^\n]*className="admin__nowrap"/);
  });

  it("calls the score 類似度", () => {
    expect(source).toContain('header: "類似度"');
    expect(source).not.toContain("似ている度合い");
  });
});
