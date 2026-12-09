import { describe, expect, it } from "vitest";
import { isClickedButton } from "./pending";

function form(entries: Record<string, string>) {
  const data = new FormData();
  for (const [k, v] of Object.entries(entries)) data.set(k, v);
  return data;
}

describe("pending submit buttons", () => {
  it("shows nothing while the form is idle", () => {
    expect(isClickedButton(false, null, undefined, undefined)).toBe(false);
  });

  it("marks a button without a name as the one that was pressed", () => {
    expect(isClickedButton(true, form({}), undefined, undefined)).toBe(true);
  });

  it("marks only the pressed button when several buttons share a form", () => {
    const data = form({ intent: "reject" });
    expect(isClickedButton(true, data, "intent", "reject")).toBe(true);
    expect(isClickedButton(true, data, "intent", "approve")).toBe(false);
  });
});
