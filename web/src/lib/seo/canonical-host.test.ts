import { describe, expect, it } from "vitest";
import { canonicalRedirect } from "./canonical-host";

const SITE = "https://tsukuba-about.com";

describe("one host for search engines", () => {
  it("sends production requests on other hosts to the same path on the site domain, keeping the query", () => {
    for (const host of ["tsukuba-info-index.vercel.app", "www.tsukuba-about.com", "tsukuba-info-index-abc123-knk1313s-projects.vercel.app"]) {
      expect(canonicalRedirect(new URL(`https://${host}/events?city=tsukuba`), SITE, "production")?.toString()).toBe(
        "https://tsukuba-about.com/events?city=tsukuba",
      );
    }
  });

  it("leaves requests that already reach the site domain alone", () => {
    expect(canonicalRedirect(new URL("https://tsukuba-about.com/events"), SITE, "production")).toBeNull();
  });

  it("never redirects previews or local development, so they stay reachable on their own URLs", () => {
    const url = new URL("https://tsukuba-info-index-git-feature-knk1313s-projects.vercel.app/");
    expect(canonicalRedirect(url, SITE, "preview")).toBeNull();
    expect(canonicalRedirect(new URL("http://localhost:3000/"), SITE, undefined)).toBeNull();
  });

  it("does nothing when the site URL is missing or malformed, rather than redirecting to a wrong place", () => {
    const url = new URL("https://tsukuba-info-index.vercel.app/");
    expect(canonicalRedirect(url, undefined, "production")).toBeNull();
    expect(canonicalRedirect(url, "not a url", "production")).toBeNull();
  });
});
