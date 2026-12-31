import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export const SYNCED_FOLDERS = ["src/area", "src/canvas", "src/components"];
export const SYNCED_FILES = ["src/styles/besideText.test.ts", "src/styles/tokens.css", "src/theme.test.ts", "src/theme.ts"];

export type Manifest = Record<string, string>;

export function digest(content: Buffer | string): string {
  return createHash("sha256").update(content).digest("hex").slice(0, 16);
}

export function filesUnder(root: string, folder: string): string[] {
  const path = join(root, folder);
  if (!existsSync(path)) return [];
  return readdirSync(path, { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? filesUnder(root, `${folder}/${entry.name}`) : [`${folder}/${entry.name}`]));
}

export function syncedFiles(root: string): string[] {
  return [...SYNCED_FOLDERS.flatMap((folder) => filesUnder(root, folder)), ...SYNCED_FILES.filter((path) => existsSync(join(root, path)))].sort();
}

export function manifestOf(root: string): Manifest {
  return Object.fromEntries(syncedFiles(root).map((path) => [path, digest(readFileSync(join(root, path)))]));
}

export function editedHere(manifest: Manifest, actual: Manifest): string[] {
  return [...new Set([...Object.keys(manifest), ...Object.keys(actual)])].filter((path) => manifest[path] !== actual[path]).sort();
}

const BARE_IMPORT = /\b(?:from|import)\s*\(?\s*"((?:node:|@[\w.-]+\/)?[a-z0-9][\w.-]*)(?:\/[^"\s]*)?"/g;

export function packagesUsed(source: string): string[] {
  return [...new Set([...source.matchAll(BARE_IMPORT)].map(([, name]) => name))];
}

export interface SyncSummary {
  changed: boolean;
  from: string;
  to: string;
  commits: string[];
  files: string[];
  missing: string[];
}

export interface CheckResult {
  name: string;
  ok: boolean;
}

export function canMergeItself({ missing }: Pick<SyncSummary, "missing">, checks: readonly CheckResult[]): boolean {
  return missing.length === 0 && checks.length > 0 && checks.every((check) => check.ok);
}

export interface SyncPlan {
  changed: boolean;
  to: string;
  waiting: boolean;
  may_merge: boolean;
  check: boolean;
}

export function planOf({ changed, to }: Pick<SyncSummary, "changed" | "to">, openTitles: readonly string[], today: string, mergeItselfFrom: string): SyncPlan {
  const version = to.slice(0, 7);
  const waiting = openTitles.some((title) => title.includes(version));
  const may_merge = today >= mergeItselfFrom;
  return { changed, to: version, waiting, may_merge, check: changed && (!waiting || may_merge) };
}

export function pullRequestBody(summary: SyncSummary, checks: readonly CheckResult[]): string {
  const lines = [
    "## 概要",
    "",
    `テンプレート（\`knk1313/blog-ui-template\`）の\`main\`の部品をコピーする。\`${summary.from.slice(0, 7)}\`から\`${summary.to.slice(0, 7)}\`まで。変わったファイルは${summary.files.length}個。`,
    "",
    "## 取り込んだコミット",
    "",
    ...summary.commits.map((commit) => `- ${commit}`),
    "",
    "## チェック",
    "",
    ...checks.map((check) => `- ${check.ok ? "通った" : "失敗"}：${check.name}`),
  ];
  if (summary.missing.length) {
    lines.push("", "## このサイトに足りないパッケージ", "", "部品が使うが、`web/package.json`にない。足してからマージする。", "", ...summary.missing.map((name) => `- \`${name}\``));
  }
  return `${lines.join("\n")}\n`;
}

function git(cwd: string, ...args: string[]): string {
  return execFileSync("git", args, { cwd, encoding: "utf8" }).trim();
}

function commitsBetween(templateDir: string, from: string, to: string): string[] {
  try {
    return git(templateDir, "log", "--reverse", "--no-merges", "--format=%h %s", `${from}..${to}`, "--", ...SYNCED_FOLDERS, ...SYNCED_FILES).split("\n").filter(Boolean);
  } catch {
    return [];
  }
}

function apply(templateDir: string, summaryPath: string): void {
  const web = join(dirname(fileURLToPath(import.meta.url)), "..");
  const versionFile = join(web, "template-version");
  const from = readFileSync(versionFile, "utf8").trim();
  const to = git(templateDir, "rev-parse", "HEAD");
  const next = manifestOf(templateDir);
  const files = editedHere(manifestOf(web), next);
  const summary: SyncSummary = { changed: files.length > 0, from, to, commits: [], files, missing: [] };
  if (summary.changed) {
    for (const path of files) {
      const target = join(web, path);
      if (!(path in next)) {
        rmSync(target);
        continue;
      }
      mkdirSync(dirname(target), { recursive: true });
      writeFileSync(target, readFileSync(join(templateDir, path)));
    }
    writeFileSync(join(web, "template-files.json"), `${JSON.stringify(next, null, 2)}\n`);
    writeFileSync(versionFile, `${to}\n`);
    summary.commits = commitsBetween(templateDir, from, to);
    const { dependencies = {}, devDependencies = {} } = JSON.parse(readFileSync(join(web, "package.json"), "utf8")) as Record<string, Record<string, string> | undefined>;
    const sources = Object.keys(next).filter((path) => /\.tsx?$/.test(path));
    const used = new Set(sources.flatMap((path) => packagesUsed(readFileSync(join(templateDir, path), "utf8"))));
    summary.missing = [...used].filter((name) => !name.startsWith("node:") && !(name in dependencies) && !(name in devDependencies)).sort();
  }
  writeFileSync(summaryPath, JSON.stringify(summary));
}

function body(summaryPath: string, checksPath: string, outPath: string): void {
  const summary = JSON.parse(readFileSync(summaryPath, "utf8")) as SyncSummary;
  const checks = JSON.parse(readFileSync(checksPath, "utf8")) as CheckResult[];
  writeFileSync(outPath, pullRequestBody(summary, checks));
  console.log(`passed=${canMergeItself(summary, checks)}`);
}

function plan(summaryPath: string, openPath: string): void {
  const { TODAY, MERGE_ITSELF_FROM } = process.env;
  if (!TODAY || !MERGE_ITSELF_FROM) throw new Error("TODAY and MERGE_ITSELF_FROM are needed");
  const summary = JSON.parse(readFileSync(summaryPath, "utf8")) as SyncSummary;
  const open = JSON.parse(readFileSync(openPath, "utf8")) as { title: string }[];
  for (const [key, value] of Object.entries(planOf(summary, open.map(({ title }) => title), TODAY, MERGE_ITSELF_FROM))) console.log(`${key}=${value}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  const [command, ...args] = process.argv.slice(2);
  if (command === "apply") apply(args[0], args[1]);
  else if (command === "plan") plan(args[0], args[1]);
  else if (command === "body") body(args[0], args[1], args[2]);
  else throw new Error("usage: template-sync.mts apply <template-dir> <summary.json> | plan <summary.json> <open.json> | body <summary.json> <checks.json> <out.md>");
}
