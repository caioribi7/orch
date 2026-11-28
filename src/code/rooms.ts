/**
 * Branch Rooms: cópia isolada de um workspace para um agente trabalhar sem mexer no original.
 *
 * - "worktree": `git worktree add` (rápido, divide o .git com o original);
 * - "copy": `git clone --local` (isolamento total, ocupa mais disco).
 * A room é um workspace normal com `room` preenchido; o canvas do pai é copiado e os caminhos
 * que apontavam para a pasta do pai passam a apontar para a da room. As pastas ficam em
 * ~/.orch/rooms/. "Land" leva o trabalho de volta (merge, squash, rebase ou PR/MR).
 */
import type { Id, RoomInfo, Workspace } from "@/core/model";
import { readJson, storageRoot } from "@/core/storage";
import { hostOs } from "@/portal/browser";
import { useApp } from "@/state/appStore";
import { useCanvas } from "@/state/canvasStore";
import { copyCanvas, deleteCanvasFiles, loadCanvas } from "@/state/persist";
import { updateNodes } from "@/canvas/ops";
import { hibernateWorkspace } from "@/terminals/sessions";
import { fileOp, git, join, providerOf, run, slug } from "./git";

export type LandMethod = "merge" | "squash" | "rebase" | "pr";

const ws = (id: Id) => useApp.getState().workspaces.find((w) => w.id === id);
export const roomsOf = (parentId: Id) => useApp.getState().workspaces.filter((w) => w.room?.parent === parentId);

/** Roda um hook (setup/run/teardown) na pasta da room; devolve a saída. */
export async function runHook(dir: string, script?: string): Promise<string> {
  if (!script?.trim()) return "";
  const win = /windows/i.test(navigator.userAgent);
  const r = await run(win ? "cmd" : "sh", win ? ["/c", script] : ["-c", script], dir);
  if (r.code !== 0) throw new Error(`hook: ${(r.stderr || r.stdout).trim()}`);
  return r.stdout.trim();
}

/** Copia o canvas do pai e troca os caminhos da pasta do pai pelos da room. */
async function cloneCanvas(parent: Workspace, roomId: Id, dir: string) {
  await copyCanvas(parent.id, roomId);
  await loadCanvas(roomId);
  const c = useCanvas.getState().canvases[roomId];
  if (!c) return;
  const swap = (p?: string) => (p && parent.dir && p.startsWith(parent.dir) ? dir + p.slice(parent.dir.length) : p);
  const doc = updateNodes(c.doc, Object.keys(c.doc.nodes), (n) => ({
    ...n,
    ...(n.term ? { term: { ...n.term, cwd: swap(n.term.cwd) ?? "" } } : {}),
    ...(n.kind === "fileTree" && n.file ? { file: { ...n.file, path: swap(n.file.path)! } } : {}),
  }));
  useCanvas.getState().commit(roomId, doc);
}

export async function createRoom(parentId: Id, name: string, opts: { kind?: RoomInfo["kind"]; base?: string; fromPr?: number; branch?: string } = {}): Promise<Id> {
  const parent = ws(parentId);
  if (!parent?.dir) throw new Error("workspace has no folder");
  if (parent.room) throw new Error("create rooms from the original workspace, not from a room");
  const kind = opts.kind ?? "worktree";
  const s = slug(name);
  const dir = join(join(await storageRoot(), "rooms"), `${slug(parent.name)}-${s}-${Date.now().toString(36).slice(-4)}`);
  const base = opts.base || (await git(parent.dir, "branch", "--show-current")).trim() || "HEAD";
  let branch = opts.branch || `orch/${s}`;
  const existing = !!opts.branch || !!opts.fromPr;

  if (opts.fromPr) {
    const remote = (await git(parent.dir, "remote", "get-url", "origin").catch(() => "")).trim();
    const ref = providerOf(remote) === "gitlab" ? `merge-requests/${opts.fromPr}/head` : `pull/${opts.fromPr}/head`;
    branch = `pr-${opts.fromPr}`;
    await git(parent.dir, "fetch", "origin", `${ref}:${branch}`);
  }
  await fileOp("mkdir", join(await storageRoot(), "rooms")).catch(() => {});
  if (kind === "worktree") {
    await git(parent.dir, "worktree", "add", ...(existing ? [dir, branch] : ["-b", branch, dir, base]));
  } else {
    // Cópia independente. Copy-on-write onde o sistema de arquivos suporta (APFS: cp -c; btrfs/XFS:
    // --reflink=auto): instantâneo e sem ocupar disco até mudar. No Windows (ou se falhar), clone local.
    const os = hostOs();
    const cow = os === "mac" ? await run("cp", ["-c", "-R", parent.dir, dir]) : os === "linux" ? await run("cp", ["-R", "--reflink=auto", parent.dir, dir]) : null;
    if (!cow || cow.code !== 0) await git(parent.dir, "clone", "--local", "--no-hardlinks", parent.dir, dir);
    await git(dir, "switch", ...(existing ? [branch] : ["-c", branch]));
  }
  const prev = useApp.getState().activeWorkspaceId;
  const id = useApp.getState().createWorkspace({
    name: `${parent.name} · ${name}`,
    hubId: parent.hubId,
    icon: "git-branch",
    color: parent.color,
    dir,
    agentInstructions: parent.agentInstructions,
    background: parent.background,
    ide: parent.ide,
    room: { parent: parent.id, branch, base, kind, status: "working", ...(opts.fromPr ? { pr: `#${opts.fromPr}` } : {}) },
  });
  if (prev) useApp.getState().setActiveWorkspace(prev);
  await cloneCanvas(parent, id, dir);
  await runHook(dir, parent.hooks?.setup);
  return id;
}

export function setRoomStatus(id: Id, status: NonNullable<RoomInfo["status"]>) {
  const w = ws(id);
  if (w?.room) useApp.getState().updateWorkspace(id, { room: { ...w.room, status } });
}

/** Leva o trabalho da room para o branch base do pai. Devolve uma frase do que foi feito. */
export async function landRoom(id: Id, method: LandMethod): Promise<string> {
  const w = ws(id);
  const parent = w?.room && ws(w.room.parent);
  if (!w?.room || !parent) throw new Error("not a room");
  const { branch, base } = w.room;
  if ((await git(w.dir, "status", "--porcelain")).trim()) throw new Error("the room has uncommitted changes: commit them first");

  if (method === "pr") {
    await git(w.dir, "push", "-u", "origin", branch);
    const remote = (await git(w.dir, "remote", "get-url", "origin")).trim();
    const prov = providerOf(remote);
    const custom = await customProvider(remote);
    const r = custom
      ? await run(custom[0]!, custom.slice(1).map((a) => a.replace("{branch}", branch).replace("{base}", base)), w.dir)
      : prov === "gitlab"
        ? await run("glab", ["mr", "create", "--fill", "--yes", "--source-branch", branch, "--target-branch", base], w.dir)
        : await run("gh", ["pr", "create", "--fill", "--head", branch, "--base", base], w.dir);
    if (r.code !== 0) throw new Error((r.stderr || r.stdout).trim() || "gh/glab failed");
    const url = /https?:\/\/\S+/.exec(r.stdout)?.[0] ?? r.stdout.trim();
    useApp.getState().updateWorkspace(id, { room: { ...w.room, pr: url, status: "review" } });
    return `opened ${url}`;
  }
  if ((await git(parent.dir, "status", "--porcelain", "--untracked-files=no")).trim()) throw new Error("the original workspace has uncommitted changes");
  const current = (await git(parent.dir, "branch", "--show-current")).trim();
  if (current !== base) await git(parent.dir, "switch", base);
  // Num clone, o branch da room está em outro repositório: busca antes.
  const src = w.room.kind === "copy" ? `room/${branch}` : branch;
  if (w.room.kind === "copy") await git(parent.dir, "fetch", w.dir, `${branch}:${src}`, "--force");
  if (method === "merge") await git(parent.dir, "merge", "--no-ff", "-m", `Land room ${w.name}`, src);
  else if (method === "squash") {
    await git(parent.dir, "merge", "--squash", src);
    await git(parent.dir, "commit", "-m", `Land room ${w.name} (squash)`);
  } else {
    await git(w.dir, "rebase", base);
    if (w.room.kind === "copy") await git(parent.dir, "fetch", w.dir, `${branch}:${src}`, "--force");
    await git(parent.dir, "merge", "--ff-only", src);
  }
  useApp.getState().updateWorkspace(id, { room: { ...w.room, status: "done" } });
  return `${method} of ${branch} into ${base} done`;
}

/** Atualiza o status pelo PR (gh pr view / glab mr view). */
export async function trackPr(id: Id): Promise<string | null> {
  const w = ws(id);
  if (!w?.room?.pr) return null;
  const gl = /gitlab/i.test(w.room.pr);
  const r = gl ? await run("glab", ["mr", "view", w.room.branch, "-F", "json"], w.dir) : await run("gh", ["pr", "view", w.room.pr, "--json", "state", "-q", ".state"], w.dir);
  if (r.code !== 0) return null;
  const state = gl ? (/"state":\s*"(\w+)"/.exec(r.stdout)?.[1] ?? "") : r.stdout.trim();
  if (/merged/i.test(state)) setRoomStatus(id, "done");
  return state;
}

export async function deleteRoom(id: Id, opts: { keepBranch?: boolean } = {}) {
  const w = ws(id);
  const parent = w?.room && ws(w.room.parent);
  if (!w?.room) throw new Error("not a room");
  hibernateWorkspace(id);
  await runHook(w.dir, parent?.hooks?.teardown).catch(() => {});
  if (w.room.kind === "worktree" && parent) {
    await git(parent.dir, "worktree", "remove", "--force", w.dir).catch(() => fileOp("remove", w.dir));
    await git(parent.dir, "worktree", "prune").catch(() => {});
    if (!opts.keepBranch) await git(parent.dir, "branch", "-D", w.room.branch).catch(() => {});
  } else await fileOp("remove", w.dir).catch(() => {});
  if (useApp.getState().activeWorkspaceId === id && parent) useApp.getState().setActiveWorkspace(parent.id);
  useApp.getState().deleteWorkspace(id);
  await deleteCanvasFiles(id);
}

/**
 * Provedores customizados em ~/.orch/providers.json:
 * `[{ "match": "gitea.minhaempresa.com", "createPr": ["tea", "pr", "create", "--head", "{branch}", "--base", "{base}"] }]`
 */
export interface CustomProvider {
  match: string;
  createPr: string[];
}
export async function customProvider(remote: string): Promise<string[] | null> {
  const list = (await readJson<CustomProvider[]>("providers.json").catch(() => null)) ?? [];
  return (Array.isArray(list) ? list : []).find((p) => p.match && remote.includes(p.match) && p.createPr?.length)?.createPr ?? null;
}

export function renameRoom(id: Id, name: string) {
  const w = ws(id);
  const parent = w?.room && ws(w.room.parent);
  if (w) useApp.getState().updateWorkspace(id, { name: parent ? `${parent.name} · ${name}` : name });
}

/** Texto para o agente da room atender o review e os checks do PR. */
export function reviewPrompt(w: Workspace): string {
  const pr = w.room?.pr?.replace("#", "") || w.room?.branch || "";
  return `Address the review on PR ${pr}: read the comments with \`gh pr view ${pr} --comments\` and the failing checks with \`gh pr checks ${pr}\` (GitLab: glab mr view / glab ci status). Fix each point, commit, push, and summarize what you changed.`;
}

export async function openInIde(id: Id) {
  const w = ws(id);
  if (!w?.dir) return;
  const parent = w.room && ws(w.room.parent);
  const ide = w.ide || parent?.ide || useApp.getState().ui.editor || "code";
  const r = await run(ide, [w.dir]);
  if (r.code !== 0) throw new Error(`${ide}: ${(r.stderr || "not found").trim()}`);
}
