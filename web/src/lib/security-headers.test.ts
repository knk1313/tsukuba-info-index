import { describe, expect, it } from "vitest";
import { contentSecurityPolicy, securityHeaders } from "./security-headers";

const header = (name: string) => securityHeaders(true).find((h) => h.key === name)?.value;

describe("security headers", () => {
  it("forbids other sites from framing any page", () => {
    expect(header("X-Frame-Options")).toBe("DENY");
    expect(contentSecurityPolicy(true)).toContain("frame-ancestors 'none'");
  });

  it("stops MIME sniffing and limits referrers sent to other sites", () => {
    expect(header("X-Content-Type-Options")).toBe("nosniff");
    expect(header("Referrer-Policy")).toBe("strict-origin-when-cross-origin");
  });

  it("only lets forms post back to this site and blocks plugins and base tag hijacking", () => {
    const csp = contentSecurityPolicy(true);
    expect(csp).toContain("form-action 'self'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("base-uri 'self'");
  });

  it("allows eval only in development, where the dev server needs it", () => {
    expect(contentSecurityPolicy(true)).not.toContain("'unsafe-eval'");
    expect(contentSecurityPolicy(false)).toContain("'unsafe-eval'");
  });

  it("lets the browser talk only to this site and Supabase", () => {
    expect(contentSecurityPolicy(true)).toContain("connect-src 'self' https://*.supabase.co");
  });

  it("lets images come from the Geospatial Information Authority, whose map tiles the season pages show, and from no other site", () => {
    expect(contentSecurityPolicy(true)).toContain("img-src 'self' data: blob: https://cyberjapandata.gsi.go.jp;");
  });
});

describe("security headers with GA4", () => {
  it("allows the GA4 script and its beacons only when analytics is on", () => {
    const on = contentSecurityPolicy(true, { analytics: true });
    expect(on).toMatch(/script-src [^;]*https:\/\/www\.googletagmanager\.com/);
    expect(on).toMatch(/connect-src [^;]*https:\/\/\*\.google-analytics\.com/);
    expect(on).toMatch(/connect-src [^;]*https:\/\/\*\.analytics\.google\.com/);
    expect(on).toMatch(/img-src [^;]*https:\/\/\*\.google-analytics\.com/);
  });

  it("keeps Google hosts out of the policy when analytics is off", () => {
    expect(contentSecurityPolicy(true)).not.toContain("google");
    expect(contentSecurityPolicy(true, { analytics: false })).not.toContain("google");
  });
});
