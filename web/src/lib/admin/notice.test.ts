import { describe, expect, it } from "vitest";
import actions from "./actions.ts?raw";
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
    expect(trustedOrigin("https://example.org", "https://example.org/")).toBe("https://example.org");
    expect(trustedOrigin("http://localhost:3000", "https://example.org")).toBe("http://localhost:3000");
    expect(trustedOrigin("https://evil.example", "https://example.org")).toBe("https://example.org");
    expect(trustedOrigin(null, "https://example.org")).toBe("https://example.org");
  });

  it("falls back to the address of the site as every page knows it, never to an empty one, since a link in a mail needs a host", () => {
    expect(actions).toContain('trustedOrigin((await headers()).get("origin"), siteUrl())');
  });
});
