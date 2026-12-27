import { describe, expect, it } from "vitest";
import css from "./site.css?raw";

describe("a page that is still loading", () => {
  it("keeps the footer below the first screen, so it does not jump when 読み込んでいます gives way to the content; the cost is that the footer of a very short page is one scroll away", () => {
    const main = /@media screen \{\s*\.app > main \{([^}]*)\}/.exec(css)?.[1] ?? "";
    expect(main).toMatch(/min-height: 100vh;\s*min-height: 100dvh;/);
  });
});
