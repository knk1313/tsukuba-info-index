import { describe, expect, it } from "vitest";
import { canonicalRedirect } from "./canonical-host";

const SITE = "https://example.org";

describe("one host for search engines", () => {
  it("sends production requests on other hosts to the same path on the site domain, keeping the query", () => {
    for (const host of ["yokohama-kawasaki-info-index.vercel.app", "www.example.org", "yokohama-kawasaki-info-index-abc123-knk1313s-projects.vercel.app"]) {
      expect(canonicalRedirect(new URL(`https://${host}/events?city=yokohama-naka`), SITE, "production")?.toString()).toBe(
        "https://example.org/events?city=yokohama-naka",
      );
    }
  });

  it("leaves requests that already reach the site domain alone", () => {
    expect(canonicalRedirect(new URL("https://example.org/events"), SITE, "production")).toBeNull();
  });

  it("never redirects previews or local development, so they stay reachable on their own URLs", () => {
    const url = new URL("https://yokohama-kawasaki-info-index-git-feature-knk1313s-projects.vercel.app/");
    expect(canonicalRedirect(url, SITE, "preview")).toBeNull();
    expect(canonicalRedirect(new URL("http://localhost:3000/"), SITE, undefined)).toBeNull();
  });

  it("does nothing when the site URL is missing or malformed, rather than redirecting to a wrong place", () => {
    const url = new URL("https://yokohama-kawasaki-info-index.vercel.app/");
    expect(canonicalRedirect(url, undefined, "production")).toBeNull();
    expect(canonicalRedirect(url, "", "production")).toBeNull();
    expect(canonicalRedirect(url, "not a url", "production")).toBeNull();
  });
});
