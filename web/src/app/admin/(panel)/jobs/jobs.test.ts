import { describe, expect, it } from "vitest";
import detail from "./[id]/page.tsx?raw";
import list from "./page.tsx?raw";

describe("job change pages", () => {
  it("links each job in the list to the page of its changes", () => {
    expect(list).toContain("href={`/admin/jobs/${r.id}`}");
  });

  it("answers not found for a malformed id instead of querying the database", () => {
    expect(detail).toMatch(/if \(!isUuid\(id\)\) notFound\(\);/);
  });

  it("shows what changed before what was new, since changes are the ones that need a look", () => {
    expect(detail.indexOf("変わったもの")).toBeGreaterThan(-1);
    expect(detail.indexOf("変わったもの")).toBeLessThan(detail.indexOf("新しく取り込んだもの"));
  });
});
