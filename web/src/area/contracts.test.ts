import { describe, expect, it } from "vitest";

const parts = import.meta.glob<string>(["./*.{ts,tsx}", "../components/*.{ts,tsx}", "!./*.test.*", "!../components/*.test.*"], { query: "?raw", import: "default", eager: true });
const styles = import.meta.glob<string>(["./*.css", "../components/*.css"], { query: "?raw", import: "default", eager: true });
const HOOK_CALL = /\buse[A-Z][A-Za-z]*\(/;
const HANDLER_DEFINED = /\bon[A-Z][A-Za-z]*=\{\s*(\(|async\b|function\b|[a-z]\w*\s*=>)/;

describe("the parts a site renders on the server", () => {
  it("start with use client when they call a hook or define an event handler, since this template runs only in a browser and never fails without it, while a site loses the whole list of a page and still answers 200", () => {
    const left = Object.entries(parts).filter(([, source]) => (HOOK_CALL.test(source) || HANDLER_DEFINED.test(source)) && !source.startsWith('"use client";'));
    expect(left.map(([file]) => file)).toEqual([]);
  });
});

describe("the classes of the parts", () => {
  const UNSTYLED = ["app__nearby-mark", "is-sortable"];

  it("have their rules in the styles copied with them, not in the styles of one site; app__nearby-mark only takes the place of the white box of Leaflet, and is-sortable is the unstyled opposite of is-static", () => {
    const css = Object.values(styles).join("\n");
    const named = Object.entries(parts).flatMap(([file, source]) => [...source.matchAll(/\b(?:app__[a-z-]+|is-[a-z-]+)(?![\w$-])/g)].map(([name]) => ({ file, name })));
    const left = named.filter(({ name }) => !UNSTYLED.includes(name) && !new RegExp(`\\.${name}(?![\\w-])`).test(css));
    expect([...new Set(left.map(({ file, name }) => `${file} ${name}`))]).toEqual([]);
  });
});
