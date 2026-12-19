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

  it("gives up the lookup after one second, since every first visit to a detail page waits for it", () => {
    expect(proxy).toContain("const LOOKUP_TIMEOUT_MS = 1000;");
    expect(proxy).toContain(".abortSignal(AbortSignal.timeout(LOOKUP_TIMEOUT_MS))");
  });

  it("treats an error answer from the database, a timeout included, as a failed lookup and not as a missing record, so an outage cannot turn the pages into 404s", () => {
    expect(proxy).toContain("if (error) throw new Error(error.message);");
  });

  it("remembers a found record for as long as a page is kept before it is drawn again, and skips the lookup for thirty seconds after a failure", () => {
    expect(proxy).toContain("ttlMs: PUBLIC_CACHE_LIFE.revalidate * 1000");
    expect(proxy).toContain("failureCooldownMs: 30_000");
  });

  it("answers a missing record with the same 404 page as a malformed URL", () => {
    expect(proxy).toContain("if (detail && !(await hasPublicRecord(detail))) return notFoundResponse(request);");
    expect(proxy).toContain("if (isImpossiblePath(request.nextUrl.pathname)) return notFoundResponse(request);");
  });

  it("checks the record only after basic auth, the move to the canonical host and the malformed URL check, so none of those requests costs a lookup", () => {
    const [auth, canonical, impossible, record] = order(
      "isAuthorized(",
      "if (canonical) return",
      "if (isImpossiblePath(",
      "await hasPublicRecord(detail)",
    );
    expect(auth).toBeLessThan(canonical);
    expect(canonical).toBeLessThan(impossible);
    expect(impossible).toBeLessThan(record);
  });
});
