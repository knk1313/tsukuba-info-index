import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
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

describe("applying the template changes to this app", () => {
  let root = "";
  const template = () => join(root, "template");
  const app = (path: string) => join(root, "app/web", path);

  function git(...args: string[]): string {
    const identity = ["-c", "user.name=test", "-c", "user.email=test@example.com"];
    return execFileSync("git", [...identity, ...args], { cwd: template(), encoding: "utf8" }).trim();
  }

  function put(base: string, path: string, content: string | null): void {
    const target = join(base, path);
    if (content === null) return rmSync(target);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, content);
  }

  function commit(files: Record<string, string | null>): string {
    for (const [path, content] of Object.entries(files)) put(template(), path, content);
    git("add", "-A");
    git("commit", "-qm", "change");
    return git("rev-parse", "HEAD");
  }

  function sync(before: Record<string, string>, after: Record<string, string | null>, copies: Record<string, string> = before) {
    const from = commit(before);
    commit(after);
    for (const [path, content] of Object.entries(copies)) put(app(""), path, content);
    put(app(""), "template-version", `${from}\n`);
    const summary = join(root, "summary.json");
    execFileSync("node", [app("scripts/template-sync.mts"), "apply", template(), summary], { stdio: "pipe" });
    return JSON.parse(readFileSync(summary, "utf8")) as { rejected: string[] };
  }

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "template-sync-"));
    mkdirSync(template());
    mkdirSync(app("scripts"), { recursive: true });
    copyFileSync(join(import.meta.dirname, "template-sync.mts"), app("scripts/template-sync.mts"));
    git("init", "-q");
    execFileSync("git", ["init", "-q"], { cwd: join(root, "app") });
  });

  afterEach(() => rmSync(root, { recursive: true, force: true }));

  const block = (value: number) => `a {\n  gap: ${value}px;\n}\n\n\n\nb {\n  gap: 1px;\n}\n`;

  it("copies a change whose surrounding lines end with blank lines", () => {
    const { rejected } = sync({ "src/components/A.css": block(1) }, { "src/components/A.css": block(2).replace("}\n\n", "}\nc {}\n\n") });
    expect(readFileSync(app("src/components/A.css"), "utf8")).toBe(block(2).replace("}\n\n", "}\nc {}\n\n"));
    expect(rejected).toEqual([]);
  });

  it("copies the other files and names the one whose lines this app has changed, leaving no leftover file", () => {
    const before = { "src/components/A.css": block(1), "src/components/B.css": block(1) };
    const after = { "src/components/A.css": block(2), "src/components/B.css": block(2) };
    const { rejected } = sync(before, after, { ...before, "src/components/A.css": block(9) });
    expect(rejected).toEqual(["web/src/components/A.css"]);
    expect(readFileSync(app("src/components/A.css"), "utf8")).toBe(block(9));
    expect(existsSync(app("src/components/A.css.rej"))).toBe(false);
    expect(readFileSync(app("src/components/B.css"), "utf8")).toBe(block(2));
  });

  it("names a changed file this app does not have and a new file whose name this app already uses for something else", () => {
    const { rejected } = sync(
      { "src/components/Gone.css": block(1) },
      { "src/components/Gone.css": block(2), "src/components/New.css": block(1) },
      { "src/components/New.css": "own {}\n" },
    );
    expect(rejected.sort()).toEqual(["web/src/components/Gone.css", "web/src/components/New.css"]);
    expect(readFileSync(app("src/components/New.css"), "utf8")).toBe("own {}\n");
  });

  it("removes a file the template removed or renamed, and is silent when this app has already removed it", () => {
    const before = { "src/components/Old.css": block(1), "src/components/Moved.css": `${block(1)}moved {}\n`, "src/components/Dropped.css": "x {}\n" };
    const after = { "src/components/Old.css": null, "src/components/Moved.css": null, "src/components/Renamed.css": `${block(1)}moved {}\n`, "src/components/Dropped.css": null };
    const { rejected } = sync(before, after, { "src/components/Old.css": block(1), "src/components/Moved.css": `${block(1)}moved {}\n` });
    expect(rejected).toEqual([]);
    expect(existsSync(app("src/components/Old.css"))).toBe(false);
    expect(existsSync(app("src/components/Moved.css"))).toBe(false);
    expect(existsSync(app("src/components/Renamed.css"))).toBe(true);
  });
});
