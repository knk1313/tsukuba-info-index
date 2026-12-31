import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  SYNCED_FILES,
  SYNCED_FOLDERS,
  canMergeItself,
  editedHere,
  manifestOf,
  packagesUsed,
  planOf,
  pullRequestBody,
  syncedFiles,
  type Manifest,
  type SyncSummary,
} from "./template-sync.mts";

const web = join(import.meta.dirname, "..");
const workflow = readFileSync(join(web, "../.github/workflows/template-sync.yml"), "utf8");

describe("the parts this site copies from the template", () => {
  it("are the same as the template, file by file: change a part in knk1313/blog-ui-template and let the sync bring it here, since the next copy overwrites anything changed, added or removed on this side", () => {
    const manifest = JSON.parse(readFileSync(join(web, "template-files.json"), "utf8")) as Manifest;
    expect(editedHere(manifest, manifestOf(web))).toEqual([]);
  });

  it("are the whole folders of the parts, the canvas and the parts of an area site, with the theme and the tokens; the fonts, the links and the pages stay with the site", () => {
    expect(SYNCED_FOLDERS).toEqual(["src/area", "src/canvas", "src/components"]);
    expect(SYNCED_FILES).toEqual(["src/styles/besideText.test.ts", "src/styles/tokens.css", "src/theme.test.ts", "src/theme.ts"]);
  });

  it("names a file changed, added or removed on this side", () => {
    expect(editedHere({ a: "1", b: "1", c: "1" }, { a: "1", b: "2", d: "1" })).toEqual(["b", "c", "d"]);
  });
});

describe("a copy that merges itself", () => {
  const summary = { missing: [] };

  it("needs every check to pass, and no part that uses a package this site does not have", () => {
    const passed = { name: "npm test", ok: true };
    expect(canMergeItself(summary, [passed, { name: "npm run lint", ok: true }])).toBe(true);
    expect(canMergeItself(summary, [passed, { name: "npm run lint", ok: false }])).toBe(false);
    expect(canMergeItself({ missing: ["leaflet"] }, [passed])).toBe(false);
    expect(canMergeItself(summary, [])).toBe(false);
  });

  it("is looked for on a schedule, without a person", () => {
    expect(workflow).toMatch(/schedule:\n\s+- cron: /);
    expect(workflow).toContain("gh pr merge");
  });

  it("runs the tests, the lint, the type check and a build that needs no database itself, since a pull request opened with the token of a workflow starts no other workflow", () => {
    for (const check of ["npm test", "npm run lint", "npm run typecheck", "npm run build:compile"]) expect(workflow).toContain(`"${check}"`);
  });

  it("leaves what a check printed in the log, and fails the run when one did not pass, so a stopped sync is not green", () => {
    expect(workflow).not.toContain("/dev/null");
    expect(workflow).toMatch(/check == 'true' && steps\.check\.outputs\.passed != 'true'\n\s+run: exit 1/);
  });

  it("opens the new pull request before it closes the old ones, so one stays open when opening fails", () => {
    expect(workflow.indexOf("gh pr create")).toBeGreaterThan(0);
    expect(workflow.indexOf("gh pr create")).toBeLessThan(workflow.indexOf("gh pr close"));
  });

  it("gives the token that can write to no step that runs code of the packages or of the template", () => {
    const steps = workflow.split(/\n {6}- /);
    expect(steps[0]).not.toContain("github.token");
    expect(steps.find((step) => step.includes("npm ci"))).not.toContain("github.token");
    expect(workflow).toContain("persist-credentials: false");
  });
});

describe("what the sync does with a version", () => {
  const next = { changed: true, to: "b9b49fe1111" };
  const from = "2027-01-26";

  it("does nothing when the parts are the same as the template", () => {
    expect(planOf({ ...next, changed: false }, [], from, from)).toMatchObject({ changed: false, check: false });
  });

  it("checks a new version, and may merge it from the day itself, not before", () => {
    expect(planOf(next, ["まで（a8a38fd）"], "2027-01-25", from)).toMatchObject({ to: "b9b49fe", waiting: false, check: true, may_merge: false });
    expect(planOf(next, [], "2027-01-26", from)).toMatchObject({ check: true, may_merge: true });
  });

  it("leaves a version alone while its pull request waits for the day", () => {
    expect(planOf(next, ["部品をコピーする（b9b49feまで）"], "2027-01-25", from)).toMatchObject({ waiting: true, check: false });
  });

  it("checks a waiting version again once it may merge, so a merge or a check that failed once does not stop the sync for good", () => {
    expect(planOf(next, ["部品をコピーする（b9b49feまで）"], "2027-01-27", from)).toMatchObject({ waiting: true, check: true, may_merge: true });
  });
});

describe("the packages a part uses", () => {
  it("are read from its imports, with the scope and without the path inside, leaving out its own files", () => {
    const source = 'import type { Map } from "leaflet";\nimport "leaflet/dist/leaflet.css";\nimport { A } from "./A";\nimport("lenis");\nimport x from "@scope/name/part";\nimport { B } from "@/lib/b";';
    expect(packagesUsed(source)).toEqual(["leaflet", "lenis", "@scope/name"]);
  });

  it("does not take a prop or a property named from for a package", () => {
    const source = 'type A = Pick<Row, "from" | "to">;\nconst style = { "--from": place(from / 60, axis), "--to": place(to / 60, axis) };\nconst keys = ["from", "to"];';
    expect(packagesUsed(source)).toEqual([]);
  });

  it("finds every package of the parts here in package.json, so that the sync can merge itself", () => {
    const { dependencies, devDependencies } = JSON.parse(readFileSync(join(web, "package.json"), "utf8"));
    const used = syncedFiles(web).filter((path) => /\.tsx?$/.test(path)).flatMap((path) => packagesUsed(readFileSync(join(web, path), "utf8")));
    expect(used.filter((name) => !name.startsWith("node:") && !(name in { ...dependencies, ...devDependencies }))).toEqual([]);
  });
});

describe("the text of the pull request", () => {
  const summary: SyncSummary = { changed: true, from: "a8a38fd0000", to: "b9b49fe1111", commits: ["b9b49fe fix: 何か"], files: ["src/components/A.css"], missing: [] };

  it("lists the commits and the checks, and the missing packages only when there are some", () => {
    const text = pullRequestBody(summary, [{ name: "npm test", ok: true }, { name: "npm run lint", ok: false }]);
    expect(text).toContain("`a8a38fd`から`b9b49fe`まで");
    expect(text).toContain("- b9b49fe fix: 何か");
    expect(text).toContain("- 通った：npm test");
    expect(text).toContain("- 失敗：npm run lint");
    expect(text).not.toContain("足りないパッケージ");
    expect(pullRequestBody({ ...summary, missing: ["leaflet"] }, [])).toContain("- `leaflet`");
  });
});

describe("copying the template", () => {
  let root = "";
  const template = () => join(root, "template");
  const app = (path: string) => join(root, "app/web", path);
  const read = (path: string) => readFileSync(app(path), "utf8");

  function git(...args: string[]): string {
    const identity = ["-c", "user.name=test", "-c", "user.email=test@example.com"];
    return execFileSync("git", [...identity, ...args], { cwd: template(), encoding: "utf8" }).trim();
  }

  function put(base: string, path: string, content: string): void {
    mkdirSync(dirname(join(base, path)), { recursive: true });
    writeFileSync(join(base, path), content);
  }

  function commit(files: Record<string, string>): string {
    for (const [path, content] of Object.entries(files)) put(template(), path, content);
    git("add", "-A");
    git("commit", "-qm", "change");
    return git("rev-parse", "HEAD");
  }

  function sync(): SyncSummary {
    const summary = join(root, "summary.json");
    execFileSync("node", [app("scripts/template-sync.mts"), "apply", template(), summary], { stdio: "pipe" });
    return JSON.parse(readFileSync(summary, "utf8")) as SyncSummary;
  }

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "template-sync-"));
    mkdirSync(template());
    mkdirSync(app("scripts"), { recursive: true });
    copyFileSync(join(import.meta.dirname, "template-sync.mts"), app("scripts/template-sync.mts"));
    git("init", "-q");
    put(app(""), "package.json", JSON.stringify({ dependencies: { react: "19" } }));
  });

  afterEach(() => rmSync(root, { recursive: true, force: true }));

  it("makes every shared file the same as the template, byte for byte: new, changed, moved into a folder, and removed ones, and records what it copied", () => {
    const from = commit({ "src/components/A.css": "a {}\n" });
    put(app(""), "template-version", `${from}\n`);
    put(app(""), "src/components/A.css", "a { color: red }\n");
    put(app(""), "src/components/Gone.css", "gone {}\n");
    const to = commit({ "src/components/A.css": "a { gap: 0 }\n", "src/area/map/Pin.tsx": "export {};\n", "src/theme.ts": "export const t = 1;\n" });
    const summary = sync();
    expect(summary).toMatchObject({ changed: true, from, to, missing: [] });
    expect(summary.files).toEqual(["src/area/map/Pin.tsx", "src/components/A.css", "src/components/Gone.css", "src/theme.ts"]);
    expect(summary.commits).toHaveLength(1);
    expect(read("src/components/A.css")).toBe("a { gap: 0 }\n");
    expect(read("src/area/map/Pin.tsx")).toBe("export {};\n");
    expect(existsSync(app("src/components/Gone.css"))).toBe(false);
    expect(read("template-version")).toBe(`${to}\n`);
    expect(editedHere(JSON.parse(read("template-files.json")) as Manifest, manifestOf(app("")))).toEqual([]);
  });

  it("leaves the files outside the shared folders alone, on both sides", () => {
    put(app(""), "template-version", `${commit({ "src/App.css": "x {}\n", "src/components/A.css": "a {}\n" })}\n`);
    put(app(""), "src/platform/link.tsx", "own\n");
    sync();
    expect(existsSync(app("src/App.css"))).toBe(false);
    expect(read("src/platform/link.tsx")).toBe("own\n");
  });

  it("changes nothing, the version included, when only the sample pages of the template moved on", () => {
    const from = commit({ "src/components/A.css": "a {}\n" });
    put(app(""), "template-version", `${from}\n`);
    put(app(""), "src/components/A.css", "a {}\n");
    commit({ "src/App.css": "x {}\n" });
    expect(sync()).toMatchObject({ changed: false, files: [] });
    expect(read("template-version")).toBe(`${from}\n`);
  });

  it("names a package that a part uses and this site does not have", () => {
    put(app(""), "template-version", `${commit({ "src/area/Map.tsx": 'import L from "leaflet";\nimport { useRef } from "react";\n' })}\n`);
    expect(sync().missing).toEqual(["leaflet"]);
  });

  it("still copies when the last version is no longer in the history of the template", () => {
    commit({ "src/components/A.css": "a {}\n" });
    put(app(""), "template-version", "0000000000000000000000000000000000000000\n");
    expect(sync()).toMatchObject({ changed: true, commits: [] });
  });
});
