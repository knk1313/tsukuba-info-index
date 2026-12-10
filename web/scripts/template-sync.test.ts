import { describe, expect, it } from "vitest";
import { classifyChanges, needsUseClient, withUseClient, SYNCED_PATHS } from "./template-sync.mts";

describe("which template changes are copied automatically", () => {
  it("copies the components, the canvas, the styles and the theme, which this app keeps as copies", () => {
    expect(SYNCED_PATHS).toEqual(["src/components", "src/canvas", "src/styles", "src/theme.ts", "src/theme.test.ts"]);
    const { synced } = classifyChanges(["src/components/Tag.tsx", "src/canvas/groups.tsx", "src/styles/tokens.css", "src/theme.ts"]);
    expect(synced).toHaveLength(4);
  });

  it("flags files whose changes this app must mirror by hand, such as the demo site CSS and the dependencies", () => {
    const { manual } = classifyChanges(["src/App.css", "src/AdminPage.css", "package.json", "vite.config.ts", "src/main.tsx"]);
    expect(manual).toEqual(["src/App.css", "src/AdminPage.css", "package.json", "vite.config.ts", "src/main.tsx"]);
  });

  it("ignores the template's own demo pages, README and deploy settings", () => {
    const result = classifyChanges(["README.md", "src/ArticlePage.tsx", ".github/workflows/pages.yml", "public/favicon.svg"]);
    expect(result).toEqual({ synced: [], manual: [] });
  });
});

describe("client components among new template files", () => {
  it("marks a component that calls a React hook or defines an event handler", () => {
    expect(needsUseClient('import { useState } from "react";\nexport function A() { const [x] = useState(0); return x; }')).toBe(true);
    expect(needsUseClient("export function B() { return <button onClick={() => alert(1)} />; }")).toBe(true);
  });

  it("leaves a component that only passes a handler it received, as ArticleCard does", () => {
    expect(needsUseClient("export function C({ onLikedChange }) { return <Like onLikedChange={onLikedChange} />; }")).toBe(false);
  });

  it("adds the marker once at the top", () => {
    const marked = withUseClient("export const x = 1;\n");
    expect(marked).toBe('"use client";\n\nexport const x = 1;\n');
    expect(withUseClient(marked)).toBe(marked);
  });
});

describe("pull request body", () => {
  it("lists the commits, the checks, and anything that needs a person", async () => {
    const { pullRequestBody } = await import("./template-sync.mts");
    const text = pullRequestBody(
      { changed: true, from: "a8a38fd0000", to: "b9b49fe1111", commits: ["b9b49fe fix: 何か"], manual: ["src/App.css"], rejected: [] },
      [{ name: "npm test", ok: true }, { name: "npm run lint", ok: false }],
    );
    expect(text).toContain("`a8a38fd`から`b9b49fe`まで");
    expect(text).toContain("- b9b49fe fix: 何か");
    expect(text).toContain("- 通った：npm test");
    expect(text).toContain("- 失敗：npm run lint");
    expect(text).toContain("- `src/App.css`");
    expect(text).not.toContain("当たらなかった差分");
  });
});

describe("files that already match the template", () => {
  it("compares files without the use client markers, imports and blank lines this app changes when copying", async () => {
    const { sameAfterCopy } = await import("./template-sync.mts");
    const template = 'import { A } from "./A";\n\nexport function B() {\n  return <A />;\n}\n';
    const copy = '"use client";\n\nimport { A } from "@/components/A";\nexport function B() {\n  return <A />;\n}\n';
    expect(sameAfterCopy(template, copy)).toBe(true);
    expect(sameAfterCopy(template, copy.replace("<A />", "<A x />"))).toBe(false);
  });
});
