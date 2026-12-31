import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import regular from "@fontsource/noto-sans-jp/400.css?raw";
import bold from "@fontsource/noto-sans-jp/700.css?raw";
import gitignore from "../../.gitignore?raw";
import pkg from "../../package.json";
import layout from "../app/layout.tsx?raw";
import generated from "./noto-sans-jp.css?raw";
import { buildNotoSansJpCss, fontFiles } from "./notoSansJpCss";

describe("Noto Sans JP, served from this site with its metrics rewritten", () => {
  it("ships a stylesheet that matches the installed package, so updating the package without regenerating fails here (npm run fonts)", () => {
    expect(generated).toBe(buildNotoSansJpCss(regular, bold));
  });

  it("points all 124 unicode-range subsets of both weights at the rewritten WOFF2 files and drops the WOFF fallback, which no supported browser needs", () => {
    expect(generated.match(/@font-face \{/g)).toHaveLength(248);
    expect(fontFiles(generated)).toHaveLength(248);
    expect(generated).not.toContain(".woff)");
    expect(generated).not.toContain("node_modules");
    for (const file of fontFiles(generated)) {
      expect(existsSync(join(__dirname, "../../node_modules/@fontsource/noto-sans-jp/files", file)), file).toBe(true);
    }
  });

  it("leaves the metrics to the font files, with no ascent-override that newer Safari and Chrome would apply on top and older Safari would skip", () => {
    expect(generated).not.toMatch(/-override/);
  });

  it("makes the font files before every build and dev start, so they stay out of git and never go stale", () => {
    expect(pkg.scripts.prebuild).toMatch(/(?:^|&& )npm run fonts$/);
    expect(pkg.scripts.predev).toMatch(/(?:^|&& )npm run fonts$/);
    expect(gitignore).toContain("/src/styles/noto-sans-jp/");
    expect(readFileSync(join(__dirname, "../../scripts/build-fonts.mts"), "utf8")).toContain("CENTERED_METRICS");
  });

  it("loads the stylesheet from the root layout just before tokens.css", () => {
    expect(layout).toContain('import "@/styles/noto-sans-jp.css";\nimport "@/styles/tokens.css";\n');
  });
});
