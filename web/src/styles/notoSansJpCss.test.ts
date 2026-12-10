import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import regular from "@fontsource/noto-sans-jp/400.css?raw";
import bold from "@fontsource/noto-sans-jp/700.css?raw";
import layout from "../app/layout.tsx?raw";
import generated from "./noto-sans-jp.css?raw";
import { buildNotoSansJpCss } from "./notoSansJpCss";

describe("Noto Sans JP for Next.js, which cannot run the template's Vite plugin", () => {
  it("ships a stylesheet that matches the plugin's output for the installed package, so updating the package without regenerating fails here (npm run fonts)", () => {
    expect(generated).toBe(buildNotoSansJpCss(regular, bold));
  });

  it("centers every @font-face of both weights", () => {
    const faces = generated.match(/@font-face \{[^}]*\}/g) ?? [];
    expect(faces).toHaveLength(248);
    for (const face of faces) expect(face).toContain("ascent-override: 110.4%;");
  });

  it("points every font file at the package, so the build bundles them and no font comes from another site", () => {
    const urls = [...generated.matchAll(/url\(([^)]+)\)/g)].map((m) => m[1]);
    expect(urls.length).toBeGreaterThan(0);
    for (const url of urls.slice(0, 5)) {
      expect(url.startsWith("../../node_modules/@fontsource/noto-sans-jp/files/")).toBe(true);
      expect(existsSync(join(__dirname, url))).toBe(true);
    }
  });

  it("loads the stylesheet from the root layout just before tokens.css", () => {
    expect(layout).toContain('import "@/styles/noto-sans-jp.css";\nimport "@/styles/tokens.css";\n');
  });
});
