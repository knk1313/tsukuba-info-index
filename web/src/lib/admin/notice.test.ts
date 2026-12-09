import { describe, expect, it } from "vitest";
import { decodeNotice, encodeNotice, trustedOrigin } from "./notice";

describe("notices carried in a short-lived cookie after a form is sent", () => {
  it("round-trips the tone, message and errors", () => {
    expect(decodeNotice(encodeNotice("error", "入力を直してください。", ["名称は空にできません"]))).toEqual({
      tone: "error",
      message: "入力を直してください。",
      errors: ["名称は空にできません"],
    });
  });

  it("ignores missing, broken or empty values instead of failing the page", () => {
    expect(decodeNotice(undefined)).toBeNull();
    expect(decodeNotice("%E0%A4%A")).toBeNull();
    expect(decodeNotice(encodeURIComponent("[1,2]"))).toBeNull();
    expect(decodeNotice(encodeNotice("success", ""))).toBeNull();
  });

  it("falls back to an info tone for unknown tones", () => {
    expect(decodeNotice(encodeURIComponent(JSON.stringify({ tone: "fatal", message: "x" })))?.tone).toBe("info");
  });

  it("caps the length of the message and the number of errors", () => {
    const notice = decodeNotice(encodeNotice("error", "あ".repeat(400), Array.from({ length: 30 }, (_, i) => String(i))));
    expect(notice?.message).toHaveLength(300);
    expect(notice?.errors).toHaveLength(20);
  });
});

describe("where the sign-in link sends the admin back", () => {
  it("trusts the request origin only when it is this site or a local server", () => {
    expect(trustedOrigin("https://tsukuba-about.com", "https://tsukuba-about.com/")).toBe("https://tsukuba-about.com");
    expect(trustedOrigin("http://localhost:3000", "https://tsukuba-about.com")).toBe("http://localhost:3000");
    expect(trustedOrigin("https://evil.example", "https://tsukuba-about.com")).toBe("https://tsukuba-about.com");
    expect(trustedOrigin(null, "https://tsukuba-about.com")).toBe("https://tsukuba-about.com");
  });
});
