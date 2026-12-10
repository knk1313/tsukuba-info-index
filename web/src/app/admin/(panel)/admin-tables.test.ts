import { describe, expect, it } from "vitest";
import entity from "./entities/[id]/page.tsx?raw";
import jobs from "./jobs/page.tsx?raw";
import sources from "./sources/page.tsx?raw";

describe("admin tables", () => {
  it("drops the explanatory note above the source list", () => {
    expect(sources).not.toContain("情報源の追加と変更は");
  });

  it("shows intervals and licenses through the Japanese labels", () => {
    expect(sources).toContain("intervalLabel(");
    expect(sources).toContain("licenseLabel(");
  });

  it("titles the original page link with a shortened source name instead of the raw URL, keeping the full name on hover", () => {
    expect(entity).toContain("linkLabel(");
    expect(entity).not.toContain("{s.source_url}</a>");
    expect(entity).toMatch(/title=\{/);
  });

  it("gives the four count columns of the job list the same width", () => {
    const widths = ["fetched", "changed", "records", "errors"].map((key) => new RegExp(`key: "${key}"[^\\n]*width: "([^"]+)"`).exec(jobs)?.[1]);
    expect(widths[0]).toBeDefined();
    expect(new Set(widths).size).toBe(1);
  });
});

describe("job summary line", () => {
  it("centers the status badge and the counts on one line", async () => {
    const detail = (await import("./jobs/[id]/page.tsx?raw")).default;
    expect(detail).toContain('<p className="admin__summary">');
  });
});

describe("column balance", () => {
  const widthOf = (source: string, key: string) => new RegExp(`key: "${key}"[^\\n]*width: "([^"]+)"`).exec(source)?.[1];

  it("splits the new items of a job 70:15:15 between name, kind and status", async () => {
    const detail = (await import("./jobs/[id]/page.tsx?raw")).default;
    expect([widthOf(detail, "name"), widthOf(detail, "kind"), widthOf(detail, "status")]).toEqual(["70%", "15%", "15%"]);
  });

  it("gives the error list's source and message columns equal room so neither wraps one character per line", async () => {
    const errors = (await import("./errors/page.tsx?raw")).default;
    expect(widthOf(errors, "source")).toBe("30%");
    expect(widthOf(errors, "message")).toBe("30%");
    expect(widthOf(errors, "at")).toBe("8em");
  });
});

describe("data list filters", () => {
  it("lets the admin narrow the data list by whether a summary is written", async () => {
    const list = (await import("./entities/page.tsx?raw")).default;
    expect(list).toContain('name="summary"');
    expect(list).toContain('label="概要"');
    const queries = (await import("../../../lib/admin/queries.ts?raw")).default;
    expect(queries).toContain('query.is("summary", null)');
    expect(queries).toContain('query.not("summary", "is", null)');
  });
});

describe("data edit form", () => {
  it("shows no helper texts under the fields or above the amenities", async () => {
    const form = (await import("../EntityForm.tsx?raw")).default;
    for (const text of ["事実だけを書きます", "例：36.0826", "例：140.1112", "分からないときは「不明」を選びます", "1行に1回分"]) {
      expect(form).not.toContain(text);
    }
    expect(form).not.toContain("description=");
  });
});
