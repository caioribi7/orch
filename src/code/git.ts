/**
 * Git e arquivos para a árvore, o editor e as Branch Rooms.
 * Git = o `git` do usuário (via proc_run no Rust); nada de libgit embutido. Parsers puros
 * exportados para os testes (code.test.ts).
 */
import { invoke } from "@tauri-apps/api/core";
import { isTauri } from "@/core/storage";

export interface Entry {
  name: string;
  path: string;
  dir: boolean;
  size: number;
  mtime: number;
  link: boolean;
}

export interface ProcOutput {
  code: number | null;
  stdout: string;
  stderr: string;
}

export const listDir = (dir: string) => (isTauri ? invoke<Entry[]>("fs_list", { dir }) : Promise.resolve([] as Entry[]));
export const fileOp = (op: "mkdir" | "touch" | "rename" | "remove" | "copy", path: string, to?: string) => invoke<void>("fs_op", { op, path, to: to ?? null });
export const searchFiles = (root: string, query: string, content: boolean) =>
  isTauri ? invoke<[string, number, string][]>("fs_search", { root, query, content }) : Promise.resolve([] as [string, number, string][]);
export const readFile = (path: string) => (isTauri ? invoke<string | null>("fs_read_text", { path }) : Promise.resolve(null));
export const writeFile = (path: string, contents: string) => invoke<void>("fs_write_text", { path, contents });

export function run(program: string, args: string[], cwd?: string): Promise<ProcOutput> {
  if (!isTauri) return Promise.resolve({ code: 1, stdout: "", stderr: "desktop only" });
  return invoke<ProcOutput>("proc_run", { program, args, cwd: cwd || null });
}

/** Roda git e devolve stdout; erro = exceção com o stderr (para mostrar ao usuário). */
export async function git(cwd: string, ...args: string[]): Promise<string> {
  const r = await run("git", args, cwd);
  if (r.code !== 0) throw new Error((r.stderr || r.stdout || `git ${args[0]} failed`).trim());
  return r.stdout;
}

export const sep = (p: string) => (p.includes("\\") && !p.includes("/") ? "\\" : "/");
export const join = (a: string, b: string) => `${a.replace(/[\\/]+$/, "")}${sep(a)}${b}`;
export const dirname = (p: string) => p.replace(/[\\/][^\\/]*$/, "") || p;
export const basename = (p: string) => p.replace(/[\\/]+$/, "").split(/[\\/]/).pop() ?? p;
/** Caminho relativo à raiz, sempre com "/". */
export const rel = (root: string, p: string) => p.slice(root.replace(/[\\/]+$/, "").length + 1).replace(/\\/g, "/");

export type GitState = "M" | "A" | "D" | "R" | "?" | "U";
export type StatusMap = Map<string, { state: GitState; staged: boolean }>;

/** `git status --porcelain=v1` → caminho relativo ("/") → estado e se está staged. */
export function parseStatus(out: string): StatusMap {
  const m: StatusMap = new Map();
  for (const line of out.split("\n")) {
    if (line.length < 4) continue;
    const x = line[0]!;
    const y = line[1]!;
    let path = line.slice(3).trim();
    if (path.includes(" -> ")) path = path.split(" -> ")[1]!;
    path = path.replace(/^"|"$/g, "");
    const conflict = x === "U" || y === "U" || (x === "A" && y === "A") || (x === "D" && y === "D");
    const code = conflict ? "U" : x === "?" ? "?" : y !== " " ? y : x;
    const state = (["M", "A", "D", "R", "?", "U"].includes(code) ? code : "M") as GitState;
    m.set(path, { state, staged: x !== " " && x !== "?" && !conflict });
  }
  return m;
}

/** Estado de uma pasta = conflito se houver, senão o primeiro estado achado. */
export function folderState(status: StatusMap, relDir: string): GitState | undefined {
  const pre = relDir ? `${relDir}/` : "";
  let found: GitState | undefined;
  for (const [p, s] of status) {
    if (!p.startsWith(pre)) continue;
    if (s.state === "U") return "U";
    found ??= s.state;
  }
  return found;
}

export interface DiffLine {
  kind: "add" | "del" | "ctx" | "hunk" | "meta";
  text: string;
}
export interface DiffFile {
  path: string;
  lines: DiffLine[];
}

/** `git diff` (unificado) → arquivos com linhas classificadas. */
export function parseDiff(out: string): DiffFile[] {
  const files: DiffFile[] = [];
  let cur: DiffFile | null = null;
  for (const line of out.split("\n")) {
    if (line.startsWith("diff --git ")) {
      cur = { path: line.replace(/^diff --git a\/.* b\//, ""), lines: [] };
      files.push(cur);
    } else if (!cur) continue;
    else if (line.startsWith("@@")) cur.lines.push({ kind: "hunk", text: line });
    else if (/^(index |--- |\+\+\+ |new file|deleted file|similarity|rename |old mode|new mode|Binary)/.test(line)) cur.lines.push({ kind: "meta", text: line });
    else if (line.startsWith("+")) cur.lines.push({ kind: "add", text: line });
    else if (line.startsWith("-")) cur.lines.push({ kind: "del", text: line });
    else if (line) cur.lines.push({ kind: "ctx", text: line });
  }
  return files;
}

/**
 * Patch com uma única linha alterada (stage por linha com `git apply --cached`).
 * `body` = linhas do bloco (sem o @@); `pick` = índice da linha + ou - escolhida.
 */
export function singleLinePatch(path: string, hunkHeader: string, body: DiffLine[], pick: number): string {
  const m = /^@@ -(\d+)/.exec(hunkHeader);
  const start = Number(m?.[1] ?? 1);
  const out: string[] = [];
  let oldN = 0;
  let newN = 0;
  body.forEach((l, i) => {
    if (l.kind === "ctx") {
      out.push(l.text.startsWith(" ") ? l.text : ` ${l.text}`);
      oldN++;
      newN++;
    } else if (l.kind === "del") {
      // Remoção não escolhida vira contexto (a linha continua lá).
      out.push(i === pick ? l.text : ` ${l.text.slice(1)}`);
      oldN++;
      if (i !== pick) newN++;
    } else if (l.kind === "add" && i === pick) {
      // Adição não escolhida some do patch.
      out.push(l.text);
      newN++;
    }
  });
  return `diff --git a/${path} b/${path}\n--- a/${path}\n+++ b/${path}\n@@ -${start},${oldN} +${start},${newN} @@\n${out.join("\n")}\n`;
}

/** Provedor do remoto (para o Land por PR/MR). */
export function providerOf(remoteUrl: string): "github" | "gitlab" | null {
  if (/github\.com[:/]/i.test(remoteUrl)) return "github";
  if (/gitlab/i.test(remoteUrl)) return "gitlab";
  return null;
}

export const slug = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40) || "room";
