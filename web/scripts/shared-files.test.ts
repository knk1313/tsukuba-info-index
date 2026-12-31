import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { readSources } from "./template-sync.mts";

const web = join(import.meta.dirname, "..");
const shared = readSources(web).find(({ name }) => name === "yokohama-kawasaki-info-index")!;

describe("the files this site shares with the site of 横浜・川崎", () => {
  it("come from the web folder of that repository, one by one, never as a whole folder, since both sites keep files of their own beside them", () => {
    expect(shared).toMatchObject({ repository: "knk1313/yokohama-kawasaki-info-index", root: "web", folders: [] });
    expect(shared.files.length).toBeGreaterThan(150);
    expect(shared.files).toEqual(shared.files.toSorted());
  });

  it("include the script that copies them and its tests, so that it is mended in one place", () => {
    expect(shared.files).toEqual(expect.arrayContaining(["scripts/template-sync.mts", "scripts/template-sync.test.ts"]));
  });

  it("leave out what tells the sites apart: the words, the menu, the kinds of records, the dates and the tiles, and also package.json, whose lock file belongs to it", () => {
    expect(shared.files.filter((path) => path.startsWith("src/site/"))).toEqual(["src/site/config.ts"]);
    expect(shared.files.filter((path) => /^(?:package|template-)/.test(path))).toEqual([]);
  });

  it("are not merged by themselves before 2027-01-26, since the effect of the pages in search results is measured until then and a copy could change them", () => {
    expect(readFileSync(join(web, "../.github/workflows/template-sync.yml"), "utf8")).toContain('MERGE_ITSELF_FROM: "2027-01-26"');
  });
});
