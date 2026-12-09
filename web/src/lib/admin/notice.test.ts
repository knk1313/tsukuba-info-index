import { describe, expect, it } from "vitest";
import { notice, readNotice } from "./notice";

describe("notices passed through the URL after a form is sent", () => {
  it("round-trips the tone, message and errors", () => {
    const params = new URLSearchParams(notice("error", "入力を直してください", ["名称は空にできません"]));
    const query = { tone: params.get("tone") ?? undefined, message: params.get("message") ?? undefined, error: params.getAll("error") };
    expect(readNotice(query)).toEqual({ tone: "error", message: "入力を直してください", errors: ["名称は空にできません"] });
  });

  it("ignores an unknown tone and shows nothing without a message", () => {
    expect(readNotice({ tone: "fatal", message: "x" })?.tone).toBe("info");
    expect(readNotice({ tone: "success" })).toBeNull();
  });
});
