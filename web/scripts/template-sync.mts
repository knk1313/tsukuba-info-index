import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";

export interface Source {
  name: string;
  repository: string;
  root: string;
  folders: string[];
  files: string[];
}

export type Manifest = Record<string, string>;
export type Versions = Record<string, string>;

const SOURCES = "template-sources.json";
const MANIFEST = "template-files.json";
const VERSIONS = "template-versions.json";

function readJson<T>(path: string): T {
  return JSON.parse(readFileSync(path, "utf8")) as T;
}

function writeJson(path: string, value: unknown): void {
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`);
}

function digest(content: Buffer): string {
  return createHash("sha256").update(content).digest("hex").slice(0, 16);
}

function filesUnder(root: string, folder: string): string[] {
  const path = join(root, folder);
  if (!existsSync(path)) return [];
  return readdirSync(path, { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? filesUnder(root, `${folder}/${entry.name}`) : [`${folder}/${entry.name}`]));
}

function covers({ folders, files }: Pick<Source, "folders" | "files">, path: string): boolean {
  return files.includes(path) || folders.some((folder) => path.startsWith(`${folder}/`));
}

export function checkedSources(sources: readonly Source[]): readonly Source[] {
  const wrong = sources.flatMap((source, index) => {
    const paths = [...source.folders, ...source.files];
    const others = sources.filter((_, other) => other !== index);
    return [
      ...(/^[\w.-]+$/.test(source.name) && /^[\w.-]+\/[\w.-]+$/.test(source.repository) ? [] : [`${source.name}: name`]),
      ...[source.root, ...paths].filter((path) => path.startsWith("/") || path.split("/").includes("..")),
      ...paths.filter((path, at) => paths.indexOf(path) !== at),
      ...source.files.filter((path) => covers({ folders: source.folders, files: [] }, path)),
      ...paths.filter((path) => others.some((other) => covers(other, path) || other.folders.includes(path))),
      ...others.filter(({ name }) => name === source.name).map(({ name }) => name),
    ];
  });
  if (wrong.length > 0) throw new Error(`${SOURCES}: ${[...new Set(wrong)].join(", ")}`);
  return sources;
}

export function readSources(web: string): readonly Source[] {
  return checkedSources(readJson<Source[]>(join(web, SOURCES)));
}

export function sharedFiles(root: string, sources: readonly Pick<Source, "folders" | "files">[]): string[] {
  return sources.flatMap(({ folders, files }) => [...folders.flatMap((folder) => filesUnder(root, folder)), ...files.filter((path) => existsSync(join(root, path)))]).sort();
}

export function manifestOf(root: string, sources: readonly Pick<Source, "folders" | "files">[]): Manifest {
  return Object.fromEntries(sharedFiles(root, sources).map((path) => [path, digest(readFileSync(join(root, path)))]));
}

export function editedHere(manifest: Manifest, actual: Manifest, sources: readonly Pick<Source, "folders" | "files">[]): string[] {
  return [...new Set([...Object.keys(manifest), ...Object.keys(actual)])].filter((path) => manifest[path] !== actual[path] && sources.some((source) => covers(source, path))).sort();
}

const BARE_IMPORT = /\b(?:from\s*|import\s*\(?\s*)"((?:node:|@[\w.-]+\/)?[a-z0-9][\w.-]*)(?:\/[^"\s]*)?"/g;

export function packagesUsed(source: string): string[] {
  return [...new Set([...source.matchAll(BARE_IMPORT)].map(([, name]) => name))];
}

export function missingPackages(root: string, paths: readonly string[], web: string): string[] {
  const { dependencies = {}, devDependencies = {} } = readJson<Record<string, Record<string, string> | undefined>>(join(web, "package.json"));
  const used = new Set(paths.filter((path) => /\.m?tsx?$/.test(path)).flatMap((path) => packagesUsed(readFileSync(join(root, path), "utf8"))));
  return [...used].filter((name) => !name.startsWith("node:") && !(name in dependencies) && !(name in devDependencies)).sort();
}

export interface SourceSummary {
  name: string;
  repository: string;
  from: string;
  to: string;
  commits: string[];
  files: string[];
  gone: string[];
  missing: string[];
}

export interface SyncSummary {
  sources: SourceSummary[];
}

export interface CheckResult {
  name: string;
  ok: boolean;
}

const short = (version: string) => version.slice(0, 7);
const changedSources = ({ sources }: SyncSummary) => sources.filter(({ files }) => files.length > 0);

export function versionOf(summary: SyncSummary): string {
  return changedSources(summary)
    .map(({ to }) => short(to))
    .join("-");
}

export function canMergeItself({ sources }: SyncSummary, checks: readonly CheckResult[]): boolean {
  return sources.every(({ missing, gone }) => missing.length === 0 && gone.length === 0) && checks.length > 0 && checks.every((check) => check.ok);
}

export interface SyncPlan {
  changed: boolean;
  to: string;
  waiting: boolean;
  may_merge: boolean;
  check: boolean;
  gone: boolean;
}

export function planOf(summary: SyncSummary, openTitles: readonly string[], today: string, mergeItselfFrom: string): SyncPlan {
  const changed = changedSources(summary).length > 0;
  const to = versionOf(summary);
  const waiting = changed && openTitles.some((title) => title.includes(`（${to}まで）`));
  const may_merge = today >= mergeItselfFrom;
  return { changed, to, waiting, may_merge, check: changed && (!waiting || may_merge), gone: summary.sources.some(({ gone }) => gone.length > 0) };
}

const listOf = (items: readonly string[]) => items.map((item) => `- ${item}`);
const codes = (items: readonly string[]) => listOf(items.map((item) => `\`${item}\``));

export function pullRequestBody(summary: SyncSummary, checks: readonly CheckResult[]): string {
  const changed = changedSources(summary);
  const missing = [...new Set(summary.sources.flatMap((source) => source.missing))].sort();
  const lines = [
    "## 概要",
    "",
    "ほかのリポジトリが持つファイルの、`main`のコピーである。直すときは、ここではなく元のリポジトリで直す。",
    "",
    ...changed.map(({ repository, from, to, files }) => `- \`${repository}\`：${from ? `\`${short(from)}\`から` : ""}\`${short(to)}\`まで。変わったファイルは${files.length}個`),
    ...changed.flatMap(({ repository, commits, files }) => [
      "",
      `## \`${repository}\`から取り込むもの`,
      "",
      ...(commits.length > 0 ? listOf(commits) : ["コミットの一覧は取れなかった。"]),
      "",
      "<details><summary>変わったファイル</summary>",
      "",
      ...codes(files),
      "",
      "</details>",
    ]),
    "",
    "## チェック",
    "",
    ...checks.map((check) => `- ${check.ok ? "通った" : "失敗"}：${check.name}`),
  ];
  if (missing.length > 0) lines.push("", "## このサイトに足りないパッケージ", "", "コピーしたファイルが使うが、`web/package.json`にない。足してからマージする。", "", ...codes(missing));
  for (const { repository, gone } of summary.sources.filter((source) => source.gone.length > 0)) {
    lines.push("", `## \`${repository}\`からなくなったファイル`, "", `一覧（\`web/${SOURCES}\`）にあるが、元のリポジトリにない。ここのファイルは消していない。名前が変わったなら一覧を直し、要らないなら一覧とここの両方から消す。`, "", ...codes(gone));
  }
  return `${lines.join("\n")}\n`;
}

function git(cwd: string, ...args: string[]): string {
  return execFileSync("git", ["--literal-pathspecs", ...args], { cwd, encoding: "utf8" }).trim();
}

function versionAt(root: string, { folders, files }: Source): string {
  return git(root, "log", "-1", "--first-parent", "--format=%H", "--", ...folders, ...files) || git(root, "rev-parse", "HEAD");
}

function commitsBetween(root: string, { folders, files }: Source, from: string, to: string): string[] {
  if (!from) return [];
  try {
    return git(root, "log", "--reverse", "--no-merges", "--format=%h %s", `${from}..${to}`, "--", ...folders, ...files).split("\n").filter(Boolean);
  } catch {
    return [];
  }
}

function copySource(web: string, root: string, source: Source, from: string): { summary: SourceSummary; manifest: Manifest } {
  const { name, repository, folders, files: listed } = source;
  const here = manifestOf(web, [source]);
  const there = manifestOf(root, [source]);
  const goneFolders = folders.map((folder) => `${folder}/`).filter((folder) => !Object.keys(there).some((path) => path.startsWith(folder)));
  const gone = [...goneFolders, ...listed.filter((path) => !(path in there))];
  const kept = Object.fromEntries(Object.entries(here).filter(([path]) => gone.includes(path) || goneFolders.some((folder) => path.startsWith(folder))));
  const manifest = { ...there, ...kept };
  const files = editedHere(here, manifest, [source]);
  for (const path of files) {
    const target = join(web, path);
    if (!(path in manifest)) {
      rmSync(target);
      continue;
    }
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, readFileSync(join(root, path)));
  }
  const to = versionAt(root, source);
  const commits = files.length > 0 ? commitsBetween(root, source, from, to) : [];
  return { summary: { name, repository, from, to, commits, files, gone, missing: missingPackages(root, Object.keys(there), web) }, manifest };
}

function apply(web: string, clones: string, summaryPath: string): void {
  const sources = readSources(web);
  const versionsPath = join(web, VERSIONS);
  const versions: Versions = existsSync(versionsPath) ? readJson<Versions>(versionsPath) : {};
  const copied = sources.map((source) => copySource(web, join(clones, source.name, source.root), source, versions[source.name] ?? ""));
  const next = Object.fromEntries(copied.map(({ summary: { name, from, to, files } }) => [name, files.length > 0 || !from ? to : from]));
  const manifest = Object.fromEntries(copied.flatMap((source) => Object.entries(source.manifest)).sort(([a], [b]) => (a < b ? -1 : 1)));
  writeJson(versionsPath, next);
  writeJson(join(web, MANIFEST), manifest);
  writeFileSync(summaryPath, JSON.stringify({ sources: copied.map(({ summary }) => summary) } satisfies SyncSummary));
}

function plan(summaryPath: string, openPath: string): void {
  const { TODAY, MERGE_ITSELF_FROM } = process.env;
  if (!TODAY || !MERGE_ITSELF_FROM) throw new Error("TODAY and MERGE_ITSELF_FROM are needed");
  const summary = readJson<SyncSummary>(summaryPath);
  const open = readJson<{ title: string }[]>(openPath);
  for (const [key, value] of Object.entries(planOf(summary, open.map(({ title }) => title), TODAY, MERGE_ITSELF_FROM))) console.log(`${key}=${value}`);
}

function body(summaryPath: string, checksPath: string, outPath: string): void {
  const summary = readJson<SyncSummary>(summaryPath);
  const checks = readJson<CheckResult[]>(checksPath);
  writeFileSync(outPath, pullRequestBody(summary, checks));
  console.log(`passed=${canMergeItself(summary, checks)}`);
}

export const COMMANDS: Record<string, { args: string[]; run: (...args: string[]) => void }> = {
  sources: { args: ["web"], run: (web) => readSources(web).forEach(({ name, repository }) => console.log(`${name} https://github.com/${repository}.git`)) },
  apply: { args: ["web", "clones", "summary.json"], run: apply },
  plan: { args: ["summary.json", "open.json"], run: plan },
  body: { args: ["summary.json", "checks.json", "out.md"], run: body },
};

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  const [name, ...args] = process.argv.slice(2);
  const command = Object.hasOwn(COMMANDS, name ?? "") ? COMMANDS[name] : undefined;
  if (!command || command.args.length !== args.length) {
    throw new Error(`usage: template-sync.mts ${Object.entries(COMMANDS).map(([key, value]) => [key, ...value.args.map((arg) => `<${arg}>`)].join(" ")).join(" | ")}`);
  }
  command.run(...args);
}
