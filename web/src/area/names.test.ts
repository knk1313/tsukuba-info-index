import { describe, expect, it } from "vitest";

const shared = import.meta.glob<string>(["../area/**/*.{ts,tsx}", "../components/**/*.{ts,tsx}", "../canvas/**/*.{ts,tsx}", "!./names.test.ts"], { query: "?raw", import: "default", eager: true });

describe("the parts every area site copies", () => {
  it("name no place that a site covers, in the parts, the tests and the canvas alike: the words of a place come in through the props, so one part serves every site", () => {
    const left = Object.entries(shared).filter(([, source]) => /つくば|筑波|茨城|土浦|守谷|牛久|うしく|ひたち|市町村|横浜|川崎|神奈川|tsukuba|ibaraki|yokohama|kawasaki/i.test(source));
    expect(left.map(([file]) => file)).toEqual([]);
  });

  it("take nothing from a site: they import only each other, the packages, and the adapters each site writes for itself (../platform, ../routes, ../theme, ../styles)", () => {
    for (const [file, source] of Object.entries(shared)) {
      for (const [, path] of source.matchAll(/(?:from|import)\s*\(?\s*"((?:\.\.\/|@\/|next\/|next")[^"]*)"/g)) {
        expect(path, file).toMatch(/^(\.\.\/)+(components|area|canvas|platform|routes|theme|styles)(\/|$|\.css)/);
      }
    }
  });
});
