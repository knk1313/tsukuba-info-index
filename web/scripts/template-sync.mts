import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export const SYNCED_PATHS = ["src/components", "src/canvas", "src/styles", "src/theme.ts", "src/theme.test.ts"];

const MANUAL_PATHS = ["src/App.css", "src/AdminPage.css", "package.json", "vite.config.ts", "src/main.tsx"];

export function classifyChanges(paths: readonly string[]): { synced: string[]; manual: string[] } {
  const inside = (path: string, root: string) => path === root || path.startsWith(`${root}/`);
  return {
    synced: paths.filter((path) => SYNCED_PATHS.some((root) => inside(path, root))),
    manual: paths.filter((path) => MANUAL_PATHS.includes(path)),
  };
}

const HOOK_CALL = /\buse[A-Z][A-Za-z]*\(/;
const HANDLER_DEFINED = /\bon[A-Z][A-Za-z]*=\{\s*(\(|async\b|function\b)/;

export function needsUseClient(source: string): boolean {
  return HOOK_CALL.test(source) || HANDLER_DEFINED.test(source);
}

export function withUseClient(source: string): string {
  return source.startsWith('"use client";') ? source : `"use client";\n\n${source}`;
}

function comparable(source: string): string {
  return source
    .split("\n")
    .filter((line) => line.trim() !== "" && line.trim() !== '"use client";' && !line.startsWith("import "))
    .join("\n");
}

export function sameAfterCopy(template: string, copy: string): boolean {
  return comparable(template) === comparable(copy);
}

export interface SyncSummary {
  changed: boolean;
  from: string;
  to: string;
  commits: string[];
  manual: string[];
  rejected: string[];
}

export interface CheckResult {
  name: string;
  ok: boolean;
}

export function pullRequestBody(summary: SyncSummary, checks: readonly CheckResult[]): string {
  const lines = [
    "## 概要",
    "",
    `テンプレート（\`knk1313/blog-ui-template\`）の\`main\`の更新を取り込む。\`${summary.from.slice(0, 7)}\`から\`${summary.to.slice(0, 7)}\`まで。`,
    "",
    "## 取り込んだコミット",
    "",
    ...summary.commits.map((commit) => `- ${commit}`),
    "",
    "## チェック",
    "",
    ...checks.map((check) => `- ${check.ok ? "通った" : "失敗"}：${check.name}`),
  ];
  if (summary.rejected.length) {
    lines.push("", "## 当たらなかった差分", "", "次のファイルは差分が当たらなかった。テンプレートの差分を見て、手で直す。", "", ...summary.rejected.map((path) => `- \`${path}\``));
  }
  if (summary.manual.length) {
    lines.push("", "## 手で合わせるもの", "", "次のファイルの変更は自動では写さない。このサイトの対応するファイルに合わせる。", "", ...summary.manual.map((path) => `- \`${path}\``));
  }
  return `${lines.join("\n")}\n`;
}

function git(cwd: string, ...args: string[]): string {
  return execFileSync("git", args, { cwd, encoding: "utf8" }).trim();
}

function findRejects(root: string): string[] {
  const found: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) walk(path);
      else if (name.endsWith(".rej")) found.push(path);
    }
  };
  walk(root);
  return found;
}

function apply(templateDir: string, summaryPath: string): void {
  const web = join(dirname(fileURLToPath(import.meta.url)), "..");
  const repo = join(web, "..");
  const versionFile = join(web, "template-version");
  const from = readFileSync(versionFile, "utf8").trim();
  const to = git(templateDir, "rev-parse", "HEAD");
  const summary: SyncSummary = { changed: from !== to, from, to, commits: [], manual: [], rejected: [] };
  if (summary.changed) {
    const { synced, manual } = classifyChanges(git(templateDir, "diff", "--name-only", from, to).split("\n").filter(Boolean));
    summary.manual = manual;
    summary.commits = git(templateDir, "log", "--reverse", "--format=%h %s", `${from}..${to}`).split("\n").filter(Boolean);
    const pending = synced.filter((path) => {
      const copy = join(web, path);
      const latest = join(templateDir, path);
      if (!existsSync(copy) || !existsSync(latest)) return true;
      return !sameAfterCopy(readFileSync(latest, "utf8"), readFileSync(copy, "utf8"));
    });
    if (pending.length) {
      const patch = git(templateDir, "diff", from, to, "--", ...pending);
      try {
        execFileSync("git", ["apply", "-p1", "--directory=web", "--reject", "--whitespace=nowarn"], { cwd: repo, input: `${patch}\n` });
      } catch {
        const rejects = findRejects(join(web, "src"));
        summary.rejected = rejects.map((path) => relative(repo, path).replace(/\.rej$/, ""));
        for (const path of rejects) unlinkSync(path);
      }
      const added = git(templateDir, "diff", "--name-only", "--diff-filter=A", from, to, "--", "src/components");
      for (const path of added.split("\n").filter((p) => p.endsWith(".tsx") && !p.endsWith(".test.tsx"))) {
        const target = join(web, path);
        if (existsSync(target) && needsUseClient(readFileSync(target, "utf8"))) {
          writeFileSync(target, withUseClient(readFileSync(target, "utf8")));
        }
      }
    }
    writeFileSync(versionFile, `${to}\n`);
  }
  writeFileSync(summaryPath, JSON.stringify(summary));
}

function body(summaryPath: string, checksPath: string, outPath: string): void {
  const summary = JSON.parse(readFileSync(summaryPath, "utf8")) as SyncSummary;
  const checks = JSON.parse(readFileSync(checksPath, "utf8")) as CheckResult[];
  writeFileSync(outPath, pullRequestBody(summary, checks));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [command, ...args] = process.argv.slice(2);
  if (command === "apply") apply(args[0], args[1]);
  else if (command === "body") body(args[0], args[1], args[2]);
  else throw new Error("usage: template-sync.mts apply <template-dir> <summary.json> | body <summary.json> <checks.json> <out.md>");
}
