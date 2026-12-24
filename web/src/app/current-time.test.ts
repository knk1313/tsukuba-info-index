import { describe, expect, it } from "vitest";

const sources = import.meta.glob<string>(["./**/*.tsx", "!./**/*.test.tsx"], { query: "?raw", import: "default", eager: true });

const functions = Object.entries(sources).flatMap(([file, source]) =>
  source
    .split(/^(?=(?:export )?(?:default )?async function )/m)
    .filter((code) => /^(export )?(default )?async function /.test(code) && code.includes("new Date()"))
    .map((code) => ({ name: `${file} ${/function (\w+)/.exec(code)?.[1]}`, code })),
);

describe("reading the current time in a page", () => {
  it("finds the functions that read it, so the check below is not empty", () => {
    expect(functions.map(({ name }) => name)).toContain("./(site)/events/page.tsx generateMetadata");
  });

  it.each(functions)(
    "waits for the request or sits in a cached function in $name, since Next.js also prerenders pages at run time for prefetching and logs an error on every request that reads the time there",
    ({ code }) => {
      const before = code.slice(0, code.indexOf("new Date()"));
      expect(before).toMatch(/await io\(\);|await connection\(\);|"use cache";/);
    },
  );
});
