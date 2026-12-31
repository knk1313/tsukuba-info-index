import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  COMMANDS,
  canMergeItself,
  checkedSources,
  editedHere,
  manifestOf,
  missingPackages,
  packagesUsed,
  planOf,
  pullRequestBody,
  readSources,
  sharedFiles,
  type Manifest,
  type Source,
  type SourceSummary,
  type SyncSummary,
  type Versions,
} from "./template-sync.mts";

const web = join(import.meta.dirname, "..");
const workflow = readFileSync(join(web, "../.github/workflows/template-sync.yml"), "utf8");
const steps = workflow.split(/\n {6}- /);
const readJson = <T,>(path: string) => JSON.parse(readFileSync(join(web, path), "utf8")) as T;
const parts = (over: Partial<Source> = {}): Source => ({ name: "parts", repository: "someone/parts", root: "", folders: ["src/components"], files: ["src/theme.ts"], ...over });
const site = (over: Partial<Source> = {}): Source => ({ name: "site", repository: "someone/site", root: "web", folders: [], files: ["src/app/(site)/[id]/page.tsx", "src/lib/a.ts"], ...over });

describe("the files this site copies from other repositories", () => {
  const sources = readSources(web);

  it("are the same as in those repositories, file by file: change a file where it is kept, which web/template-sources.json names, and let the sync bring it here, since the next copy overwrites anything changed, added or removed on this side", () => {
    expect(editedHere(readJson<Manifest>("template-files.json"), manifestOf(web, sources), sources)).toEqual([]);
  });

  it("take from the template the whole folders of the parts, the canvas and the parts of an area site, with the theme and the tokens; the fonts, the links and the pages stay with the sites", () => {
    expect(sources.find(({ name }) => name === "blog-ui-template")).toEqual({
      name: "blog-ui-template",
      repository: "knk1313/blog-ui-template",
      root: "",
      folders: ["src/area", "src/canvas", "src/components"],
      files: ["src/styles/besideText.test.ts", "src/styles/tokens.css", "src/theme.test.ts", "src/theme.ts"],
    });
  });

  it("are all here, each source with the version it was last copied at", () => {
    const here = new Set(sharedFiles(web, sources));
    expect(sources.flatMap(({ files }) => files).filter((path) => !here.has(path))).toEqual([]);
    const versions = readJson<Versions>("template-versions.json");
    expect(Object.keys(versions)).toEqual(sources.map(({ name }) => name));
    for (const version of Object.values(versions)) expect(version).toMatch(/^[0-9a-f]{40}$/);
  });

  it("names a file changed, added or removed on this side, and says nothing of a file that was taken out of the list, so that taking one out is a change of one line", () => {
    const list = [{ folders: ["src"], files: ["a"] }];
    expect(editedHere({ "src/a": "1", "src/b": "1", "src/c": "1" }, { "src/a": "1", "src/b": "2", "src/d": "1" }, list)).toEqual(["src/b", "src/c", "src/d"]);
    expect(editedHere({ a: "1", b: "1" }, { a: "1" }, list)).toEqual([]);
  });
});

describe("the list of sources", () => {
  it("lets each file come from one place only, since two sources of one file would overwrite each other in turn", () => {
    expect(checkedSources([parts(), site()])).toHaveLength(2);
    for (const second of [site({ files: ["src/theme.ts"] }), site({ files: ["src/components/A.css"] }), site({ files: ["src/lib/a.ts", "src/lib/a.ts"] }), site({ folders: ["src/components"] }), site({ name: "parts" })]) {
      expect(() => checkedSources([parts(), second])).toThrow("template-sources.json");
    }
  });

  it("names no path outside the site and no word that a shell reads as more than a name", () => {
    for (const wrong of [site({ files: ["../secret"] }), site({ files: ["/etc/hosts"] }), site({ root: "../.." }), site({ name: "a; b" }), site({ repository: "https://example.org/a" })]) {
      expect(() => checkedSources([wrong])).toThrow("template-sources.json");
    }
  });
});

const source = (over: Partial<SourceSummary> = {}): SourceSummary => ({ name: "parts", repository: "someone/parts", from: "a8a38fd0000", to: "b9b49fe1111", commits: ["b9b49fe fix: 何か"], files: ["src/components/A.css"], gone: [], missing: [], ...over });
const other = (over: Partial<SourceSummary> = {}) => source({ name: "site", repository: "someone/site", from: "1111111aaaa", to: "2222222bbbb", commits: ["2222222 feat: ほか"], files: ["src/lib/a.ts"], ...over });
const summaryOf = (...sources: SourceSummary[]): SyncSummary => ({ sources });

describe("a copy that merges itself", () => {
  it("needs every check to pass, no package that this site does not have, and no file gone from its source, in any source", () => {
    const passed = { name: "npm test", ok: true };
    expect(canMergeItself(summaryOf(source(), other()), [passed, { name: "npm run lint", ok: true }])).toBe(true);
    expect(canMergeItself(summaryOf(source()), [passed, { name: "npm run lint", ok: false }])).toBe(false);
    expect(canMergeItself(summaryOf(source(), other({ missing: ["leaflet"] })), [passed])).toBe(false);
    expect(canMergeItself(summaryOf(source(), other({ files: [], gone: ["src/lib/b.ts"] })), [passed])).toBe(false);
    expect(canMergeItself(summaryOf(source()), [])).toBe(false);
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

  it("gives the token that can write to no step that runs code of the packages or of the files just copied", () => {
    expect(steps[0]).not.toContain("github.token");
    expect(steps.find((step) => step.includes("npm ci"))).not.toContain("github.token");
    expect(workflow).toContain("persist-credentials: false");
  });

  it("runs from start to end on the script as it stood before the copy, kept aside first, since the script is itself a shared file: the steps after the copy never meet a newer one that names things differently", () => {
    const keep = workflow.indexOf('cp web/scripts/template-sync.mts "$RUNNER_TEMP/template-sync.mts"');
    expect(keep).toBeGreaterThan(0);
    expect(keep).toBeLessThan(workflow.indexOf(" sources web"));
    expect(workflow).not.toMatch(/node (?:web\/)?scripts\/template-sync\.mts/);
  });

  it("calls the commands of the script that this copy brings, with as many arguments as they take, so a script that no longer fits the workflow of a site fails here and is not merged: the token of a workflow may not change workflows, so the sync cannot bring that file along", () => {
    const calls = [...workflow.matchAll(/node "\$RUNNER_TEMP\/template-sync\.mts" ([^\n|>)]+)/g)].map(([, call]) => call.trim().split(/\s+/));
    expect(calls.map(([name]) => name).toSorted()).toEqual(Object.keys(COMMANDS).toSorted());
    for (const [name, ...args] of calls) expect(args, name).toHaveLength(COMMANDS[name].args.length);
  });

  it("clones every source that the list names, each into the folder that the copy reads", () => {
    expect(workflow).toContain('while read -r name url; do git clone --quiet "$url" "$RUNNER_TEMP/sources/$name"; done');
    expect(workflow).toContain('apply web "$RUNNER_TEMP/sources" "$RUNNER_TEMP/summary.json"');
  });

  it("fails the run when a listed file is gone from its source, even when there is nothing to copy, since nobody would hear of it otherwise", () => {
    expect(steps.at(-1)).toContain("if: steps.plan.outputs.gone == 'true'");
    expect(steps.at(-1)).toContain("exit 1");
  });
});

describe("what the sync does with a version", () => {
  const next = summaryOf(source());
  const from = "2027-01-26";

  it("does nothing when the files are the same as in every source", () => {
    expect(planOf(summaryOf(source({ files: [] }), other({ files: [] })), [], from, from)).toMatchObject({ changed: false, waiting: false, check: false, gone: false });
  });

  it("checks a new version, and may merge it from the day itself, not before", () => {
    expect(planOf(next, ["まで（a8a38fdまで）"], "2027-01-25", from)).toMatchObject({ to: "b9b49fe", waiting: false, check: true, may_merge: false });
    expect(planOf(next, [], "2027-01-26", from)).toMatchObject({ check: true, may_merge: true });
  });

  it("names the version by every source that changed, and leaves out those that did not, since their newer commits bring nothing", () => {
    expect(planOf(summaryOf(source(), other()), [], from, from).to).toBe("b9b49fe-2222222");
    expect(planOf(summaryOf(source({ files: [] }), other()), [], from, from).to).toBe("2222222");
  });

  it("leaves a version alone while its pull request waits for the day, but not when a second source has changed since", () => {
    const open = ["feat: 共通のファイルをコピーする（b9b49feまで）"];
    expect(planOf(next, open, "2027-01-25", from)).toMatchObject({ waiting: true, check: false });
    expect(planOf(summaryOf(source(), other()), open, "2027-01-25", from)).toMatchObject({ waiting: false, check: true });
  });

  it("checks a waiting version again once it may merge, so a merge or a check that failed once does not stop the sync for good", () => {
    expect(planOf(next, ["部品をコピーする（b9b49feまで）"], "2027-01-27", from)).toMatchObject({ waiting: true, check: true, may_merge: true });
  });

  it("says when a listed file is gone from its source, with or without anything to copy", () => {
    expect(planOf(summaryOf(source({ files: [], gone: ["src/theme.ts"] })), [], from, from)).toMatchObject({ changed: false, check: false, gone: true });
  });
});

describe("the packages a copied file uses", () => {
  it("are read from its imports, with the scope and without the path inside, leaving out its own files", () => {
    const scoped = ["import x from", '"@scope/name/part";'].join(" ");
    const source = `import type { Map } from "leaflet";\nimport "leaflet/dist/leaflet.css";\nimport { A } from "./A";\nimport("lenis");\n${scoped}\nimport { B } from "@/lib/b";`;
    expect(packagesUsed(source)).toEqual(["leaflet", "lenis", "@scope/name"]);
  });

  it("does not take a prop or a property named from for a package", () => {
    const source = 'type A = Pick<Row, "from" | "to">;\nconst style = { "--from": place(from / 60, axis), "--to": place(to / 60, axis) };\nconst keys = ["from", "to"];';
    expect(packagesUsed(source)).toEqual([]);
  });

  it("does not take a table that a query reads from, or bytes made from a word, for a package", () => {
    expect(packagesUsed('client.from("entities").select("name");\nclient\n  .from("events");\nBuffer.from("wOFF");')).toEqual([]);
  });

  it("are all in package.json here, for every copied file, so that the sync can merge itself", () => {
    expect(missingPackages(web, sharedFiles(web, readSources(web)), web)).toEqual([]);
  });
});

describe("the text of the pull request", () => {
  it("lists the commits of each source that changed and the checks, and the missing packages only when there are some", () => {
    const text = pullRequestBody(summaryOf(source(), other()), [{ name: "npm test", ok: true }, { name: "npm run lint", ok: false }]);
    expect(text).toContain("- `someone/parts`：`a8a38fd`から`b9b49fe`まで。変わったファイルは1個");
    expect(text).toContain("- `someone/site`：`1111111`から`2222222`まで。変わったファイルは1個");
    expect(text).toContain("## `someone/parts`から取り込むもの\n\n- b9b49fe fix: 何か\n");
    expect(text).toContain("- 2222222 feat: ほか");
    expect(text).toContain("- `src/lib/a.ts`");
    expect(text).toContain("- 通った：npm test");
    expect(text).toContain("- 失敗：npm run lint");
    expect(text).not.toMatch(/足りないパッケージ|なくなったファイル/);
    expect(pullRequestBody(summaryOf(source({ missing: ["leaflet"] })), [])).toContain("- `leaflet`");
  });

  it("leaves out a source that did not change, unless one of its files is gone, which it names with what to do", () => {
    expect(pullRequestBody(summaryOf(source(), other({ files: [] })), [])).not.toContain("someone/site");
    const text = pullRequestBody(summaryOf(source(), other({ files: [], gone: ["src/lib/b.ts"] })), []);
    expect(text).toContain("## `someone/site`からなくなったファイル");
    expect(text).toContain("- `src/lib/b.ts`");
  });
});

describe("copying the sources", () => {
  const PAGE = "src/app/(site)/[id]/page.tsx";
  let root = "";
  const app = (path: string) => join(root, "app/web", path);
  const read = (path: string) => readFileSync(app(path), "utf8");

  function git(repository: string, ...args: string[]): string {
    const identity = ["-c", "user.name=test", "-c", "user.email=test@example.com"];
    return execFileSync("git", [...identity, ...args], { cwd: join(root, "sources", repository), encoding: "utf8" }).trim();
  }

  function put(path: string, content: string): void {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, content);
  }

  function commit(repository: string, files: Record<string, string>): string {
    for (const [path, content] of Object.entries(files)) put(join(root, "sources", repository, path), content);
    git(repository, "add", "-A");
    git(repository, "commit", "-qm", "change");
    return git(repository, "rev-parse", "HEAD");
  }

  function start(sources: Source[], versions: Versions, files: Record<string, string> = {}): void {
    put(app("template-sources.json"), JSON.stringify(sources));
    put(app("template-versions.json"), JSON.stringify(versions));
    for (const [path, content] of Object.entries(files)) put(app(path), content);
  }

  function run(...args: string[]): string {
    return execFileSync("node", [join(root, "template-sync.mts"), ...args], { stdio: "pipe", encoding: "utf8" });
  }

  function sync(): SourceSummary[] {
    run("apply", app(""), join(root, "sources"), join(root, "summary.json"));
    const { sources } = JSON.parse(readFileSync(join(root, "summary.json"), "utf8")) as SyncSummary;
    const list = readSources(app(""));
    expect(editedHere(JSON.parse(read("template-files.json")) as Manifest, manifestOf(app(""), list), list)).toEqual([]);
    return sources;
  }

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "template-sync-"));
    for (const name of ["parts", "site"]) {
      mkdirSync(join(root, "sources", name), { recursive: true });
      git(name, "init", "-q");
    }
    copyFileSync(join(import.meta.dirname, "template-sync.mts"), join(root, "template-sync.mts"));
    put(app("package.json"), JSON.stringify({ dependencies: { react: "19" } }));
  });

  afterEach(() => rmSync(root, { recursive: true, force: true }));

  it("makes every shared file the same as in the template, byte for byte: new, changed, moved into a folder, and removed ones, and records what it copied", () => {
    const from = commit("parts", { "src/components/A.css": "a {}\n" });
    start([parts()], { parts: from }, { "src/components/A.css": "a { color: red }\n", "src/components/Gone.css": "gone {}\n" });
    const to = commit("parts", { "src/components/A.css": "a { gap: 0 }\n", "src/components/map/Pin.tsx": "export {};\n", "src/theme.ts": "export const t = 1;\n" });
    const [summary] = sync();
    expect(summary).toMatchObject({ from, to, missing: [], gone: [] });
    expect(summary.files).toEqual(["src/components/A.css", "src/components/Gone.css", "src/components/map/Pin.tsx", "src/theme.ts"]);
    expect(summary.commits).toHaveLength(1);
    expect(read("src/components/A.css")).toBe("a { gap: 0 }\n");
    expect(read("src/components/map/Pin.tsx")).toBe("export {};\n");
    expect(existsSync(app("src/components/Gone.css"))).toBe(false);
    expect(JSON.parse(read("template-versions.json"))).toEqual({ parts: to });
  });

  it("copies from a folder of another repository the files it names and no other, next to what comes from the template, each source with its own version", () => {
    const partsAt = commit("parts", { "src/theme.ts": "t\n" });
    const from = commit("site", { [`web/${PAGE}`]: "old\n", "web/src/lib/a.ts": "a\n", "web/src/lib/b.ts": "b\n" });
    start([parts(), site()], { parts: partsAt, site: from }, { "src/theme.ts": "t\n", [PAGE]: "old\n", "src/lib/a.ts": "a\n", "src/lib/b.ts": "own\n" });
    const to = commit("site", { [`web/${PAGE}`]: "new\n", "web/src/lib/b.ts": "theirs\n" });
    commit("site", { "docs/a.md": "later\n", "web/src/lib/b.ts": "later\n" });
    const [first, second] = sync();
    expect(first).toMatchObject({ files: [], commits: [] });
    expect(second).toMatchObject({ from, to, files: [PAGE] });
    expect(second.commits).toHaveLength(1);
    expect([read(PAGE), read("src/lib/b.ts")]).toEqual(["new\n", "own\n"]);
    expect(JSON.parse(read("template-versions.json"))).toEqual({ parts: partsAt, site: to });
  });

  it("keeps a listed file that is gone from its source, names it, and copies the rest", () => {
    const from = commit("site", { [`web/${PAGE}`]: "p\n", "web/src/lib/a.ts": "a\n" });
    start([site()], { site: from }, { [PAGE]: "p\n", "src/lib/a.ts": "a\n" });
    git("site", "rm", "-q", "web/src/lib/a.ts");
    commit("site", { [`web/${PAGE}`]: "p2\n" });
    expect(sync()[0]).toMatchObject({ files: [PAGE], gone: ["src/lib/a.ts"] });
    expect([read(PAGE), read("src/lib/a.ts")]).toEqual(["p2\n", "a\n"]);
  });

  it("keeps the files of a listed folder that is gone from its source as a whole, and names the folder", () => {
    const from = commit("parts", { "src/components/A.css": "a {}\n", "src/theme.ts": "t\n" });
    start([parts()], { parts: from }, { "src/components/A.css": "a {}\n", "src/theme.ts": "t\n" });
    git("parts", "mv", "src/components", "src/parts");
    commit("parts", { "src/theme.ts": "t2\n" });
    expect(sync()[0]).toMatchObject({ files: ["src/theme.ts"], gone: ["src/components/"] });
    expect([read("src/components/A.css"), read("src/theme.ts")]).toEqual(["a {}\n", "t2\n"]);
  });

  it("brings a file that was just added to the list, and a source that was just added, whose first version it records", () => {
    const at = commit("site", { [`web/${PAGE}`]: "p\n", "web/src/lib/a.ts": "a\n" });
    start([site()], {}, { "src/lib/a.ts": "a\n" });
    expect(sync()[0]).toMatchObject({ from: "", to: at, files: [PAGE], commits: [] });
    expect(JSON.parse(read("template-versions.json"))).toEqual({ site: at });
  });

  it("replaces the script itself like any other file, while the copy kept aside carries on", () => {
    const script = "scripts/template-sync.mts";
    const at = commit("site", { [`web/${script}`]: "throw new Error();\n" });
    start([site({ files: [script] })], { site: at }, { [script]: "old\n" });
    expect(sync()[0].files).toEqual([script]);
    put(join(root, "open.json"), "[]");
    const env = { ...process.env, TODAY: "2027-01-26", MERGE_ITSELF_FROM: "2027-01-26" };
    const plan = execFileSync("node", [join(root, "template-sync.mts"), "plan", join(root, "summary.json"), join(root, "open.json")], { env, encoding: "utf8" });
    expect(plan.trim().split("\n")).toEqual(["changed=true", `to=${at.slice(0, 7)}`, "waiting=false", "may_merge=true", "check=true", "gone=false"]);
  });

  it("leaves the files outside the shared folders alone, on both sides", () => {
    start([parts()], { parts: commit("parts", { "src/App.css": "x {}\n", "src/components/A.css": "a {}\n" }) }, { "src/platform/link.tsx": "own\n" });
    sync();
    expect(existsSync(app("src/App.css"))).toBe(false);
    expect(read("src/platform/link.tsx")).toBe("own\n");
  });

  it("changes nothing, the version included, when only other files of the source moved on, and names the last commit that touched a shared one, so a waiting pull request is not replaced for nothing", () => {
    const from = commit("parts", { "src/components/A.css": "a {}\n" });
    start([parts()], { parts: from }, { "src/components/A.css": "a {}\n" });
    commit("parts", { "src/App.css": "x {}\n" });
    expect(sync()[0]).toMatchObject({ files: [], from, to: from });
    expect(JSON.parse(read("template-versions.json"))).toEqual({ parts: from });
  });

  it("names the merge that brought a change to main, not the older commit inside it, so a change merged late counts as a new version", () => {
    commit("parts", { "src/components/A.css": "a {}\n" });
    const main = git("parts", "branch", "--show-current");
    git("parts", "switch", "-qc", "late");
    commit("parts", { "src/components/B.css": "b {}\n" });
    git("parts", "switch", "-q", main);
    commit("parts", { "src/components/A.css": "a { gap: 0 }\n" });
    git("parts", "merge", "-q", "--no-edit", "late");
    start([parts()], {});
    expect(sync()[0].to).toBe(git("parts", "rev-parse", "HEAD"));
  });

  it("names a package that a copied file uses and this site does not have", () => {
    start([parts()], { parts: commit("parts", { "src/components/Map.tsx": 'import L from "leaflet";\nimport { useRef } from "react";\n' }) });
    expect(sync()[0].missing).toEqual(["leaflet"]);
  });

  it("still copies when the last version is no longer in the history of the source", () => {
    commit("parts", { "src/components/A.css": "a {}\n" });
    start([parts()], { parts: "0000000000000000000000000000000000000000" });
    expect(sync()[0]).toMatchObject({ files: ["src/components/A.css"], commits: [] });
  });

  it("prints a name and an address for each source, for the workflow to clone", () => {
    start([parts(), site()], {});
    expect(run("sources", app(""))).toBe("parts https://github.com/someone/parts.git\nsite https://github.com/someone/site.git\n");
  });

  it("stops on a command it does not know, or one with too few arguments", () => {
    for (const args of [["copy"], ["apply", app("")], []]) expect(() => run(...args)).toThrow("usage");
  });
});
