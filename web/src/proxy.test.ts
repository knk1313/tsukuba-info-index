import { describe, expect, it } from "vitest";
import proxy from "./proxy.ts?raw";

function order(...parts: string[]): number[] {
  return parts.map((part) => {
    const at = proxy.indexOf(part);
    expect(at, part).toBeGreaterThan(-1);
    return at;
  });
}

describe("the record check a detail page passes before it is drawn", () => {
  it("reads only the kind of the record, with the public client, so row level security decides that published and stale records are the ones that exist", () => {
    expect(proxy).toContain("await publicClient()");
    expect(proxy).toContain('.from("entities")');
    expect(proxy).toContain('.select("kind")');
    expect(proxy).toContain('.eq("public_id", id)');
  });

  it("gives the lookup three seconds, since one second was too short for the first lookup of a newly started server in production, and each such failure let every unknown id through for the next thirty seconds", () => {
    expect(proxy).toContain("const LOOKUP_TIMEOUT_MS = 3000;");
    expect(proxy).toContain(".abortSignal(AbortSignal.timeout(LOOKUP_TIMEOUT_MS))");
  });

  it("treats an error answer from the database, a timeout included, as a failed lookup and not as a missing record, so an outage cannot turn the pages into 404s", () => {
    expect(proxy).toContain("if (error) throw new Error(error.message);");
  });

  it("remembers a found record for as long as a page is kept before it is drawn again, and skips the lookup for thirty seconds after a failure", () => {
    expect(proxy).toContain("ttlMs: PUBLIC_CACHE_LIFE.revalidate * 1000, failureCooldownMs: 30_000");
  });

  it("answers a missing record with the same 404 page as a malformed URL", () => {
    expect(proxy).toContain("if (detail && !(await hasPublicRecord(detail))) return notFoundResponse(request);");
    expect(proxy).toContain("if (isImpossiblePath(request.nextUrl.pathname)) return notFoundResponse(request);");
  });

  it("checks the record and the region only after basic auth, the move to the canonical host and the malformed URL check, so none of those requests costs a lookup", () => {
    const [auth, canonical, impossible, record, region] = order(
      "isAuthorized(",
      "if (canonical) return",
      "if (isImpossiblePath(",
      "await hasPublicRecord(detail)",
      "await hasRegion(region)",
    );
    expect(auth).toBeLessThan(canonical);
    expect(canonical).toBeLessThan(impossible);
    expect(impossible).toBeLessThan(record);
    expect(impossible).toBeLessThan(region);
  });
});

describe("the region check a region page passes before it is drawn", () => {
  it("reads the regions and the counts of a region with the same public functions the region pages use, so both agree on what exists", () => {
    expect(proxy).toContain('.rpc("list_regions")');
    expect(proxy).toContain('.rpc("region_counts", { p_slug: slug })');
    expect(proxy).toContain("return regionCategoryKeys(");
  });

  it("gives up each read after the same three seconds as the record lookup, and treats an error answer as a failed read and not as an empty list", () => {
    expect(proxy.split(".abortSignal(AbortSignal.timeout(LOOKUP_TIMEOUT_MS))").length - 1).toBe(3);
    expect(proxy.split("if (error) throw new Error(error.message);").length - 1).toBe(3);
  });

  it("treats an answer without a list, which the client gives for an empty response with no error, as a failed read, so a broken answer cannot turn every region page into a 404 for the whole time to live", () => {
    expect(proxy.split('if (!Array.isArray(data)) throw new Error("no list");').length - 1).toBe(2);
    expect(proxy).not.toContain("data ?? []");
  });

  it("remembers what it read for as long as the record check does, and skips reading for as long after a failure", () => {
    expect(proxy.split("REMEMBER").length - 1).toBe(3);
    expect(proxy).toContain("const REMEMBER = { ttlMs: PUBLIC_CACHE_LIFE.revalidate * 1000, failureCooldownMs: 30_000, now: Date.now };");
  });

  it("answers a missing region or category with the same 404 page as a malformed URL", () => {
    expect(proxy).toContain("if (region && !(await hasRegion(region))) return notFoundResponse(request);");
  });
});
