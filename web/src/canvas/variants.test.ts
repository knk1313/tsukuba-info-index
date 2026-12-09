import { describe, expect, it } from "vitest";
import { GROUPS } from "./groups";
import { COLUMNS } from "./layout";
import { VARIANTS } from "./variants";

describe("canvas coverage", () => {
  it("shows every exported variant in a single-prop comparison", () => {
    for (const [groupId, props] of Object.entries(VARIANTS)) {
      const group = GROUPS.find((g) => g.id === groupId);
      expect(group, `group ${groupId}`).toBeDefined();
      for (const [prop, values] of Object.entries(props)) {
        const row = group!.comparisons.find((c) => c.prop === prop);
        expect(row, `${groupId}.${prop}`).toBeDefined();
        expect(row!.slots.map((s) => s.label)).toEqual([...values]);
      }
    }
  });

  it("places every group exactly once", () => {
    const placed = COLUMNS.flat();
    expect([...placed].sort()).toEqual(GROUPS.map((g) => g.id).sort());
    expect(new Set(placed).size).toBe(placed.length);
  });

  it("uses unique row ids and slot labels", () => {
    for (const group of GROUPS) {
      const ids = group.comparisons.map((c) => c.id);
      expect(new Set(ids).size, group.id).toBe(ids.length);
      for (const row of group.comparisons) {
        const labels = row.slots.map((s) => s.label);
        expect(new Set(labels).size, `${group.id}.${row.id}`).toBe(labels.length);
      }
    }
  });
});
