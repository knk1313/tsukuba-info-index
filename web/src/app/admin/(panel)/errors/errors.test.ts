import { describe, expect, it } from "vitest";
import queries from "../../../../lib/admin/queries.ts?raw";
import source from "./page.tsx?raw";

describe("admin error list", () => {
  it("shows when, which source, which stage and what happened, without a document column", () => {
    const headers = [...source.matchAll(/header: "([^"]+)"/g)].map((m) => m[1]);
    expect(headers).toEqual(["日時", "情報源", "段階", "内容"]);
  });

  it("gives the stage column room for its label so 取得 does not wrap one character per line", () => {
    expect(source).toMatch(/key: "stage", header: "段階",[^}]*width: "6em"/);
  });

  it("does not read the document URL any more, since nothing shows it", () => {
    const body = queries.slice(queries.indexOf("export async function listErrors"));
    const listErrors = body.slice(0, body.indexOf("\n}\n"));
    expect(listErrors).toContain('.from("job_errors")');
    expect(listErrors).not.toContain("source_documents");
  });
});
