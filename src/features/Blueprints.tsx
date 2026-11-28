/**
 * Blueprints (layouts salvos, Ctrl+Alt+B) e workspace em arquivo .orch (Ctrl+Alt+X / Ctrl+Alt+I).
 *
 * Os dois usam o mesmo "pacote": canvas sem nada pessoal (stripDoc: sem env, caminhos relativos),
 * conteúdo das notas internas e os papéis próprios usados. Blueprints ficam em ~/.orch/blueprints/.
 * Importar sempre passa por uma tela de revisão: um arquivo de outra pessoa pode trazer comandos
 * de terminal que rodam ao abrir.
 */
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { create } from "zustand";
import { AlertTriangle, Download, LayoutTemplate, Pencil, RefreshCw, Trash2, Upload } from "lucide-react";
import type { CanvasDoc, Id, Role, Workspace } from "@/core/model";
import { isTauri, readText, storageRoot, writeJson, writeText } from "@/core/storage";
import i18n from "@/core/i18n";
import { Button, Dialog, confirmDialog, promptDialog } from "@/design/ui";
import { toast } from "@/design/ui/Toast";
import { useApp } from "@/state/appStore";
import { useCanvas } from "@/state/canvasStore";
import { loadCanvas } from "@/state/persist";
import { noteRel } from "@/notes/noteStore";
import { clientToWorld } from "@/canvas/controller";
import { fileOp, join, listDir, readFile, writeFile } from "@/code/git";
import { resolveDoc, stripDoc } from "./pure";

export interface Pack {
  format: "orch-blueprint" | "orch-workspace";
  version: 1;
  name: string;
  description?: string;
  createdAt: number;
  doc: CanvasDoc;
  notes: Record<Id, string>;
  roles: Role[];
  workspace?: Pick<Workspace, "icon" | "color" | "agentInstructions" | "background">;
}

const t = (k: string, o?: Record<string, unknown>) => i18n.t(k, o ?? {});
const bpDir = async () => join(await storageRoot(), "blueprints");

/** Só os nós `ids` (e os filhos de grupos escolhidos), com os cabos entre eles. */
export function subDoc(doc: CanvasDoc, ids: Id[]): CanvasDoc {
  const keep = new Set(ids);
  for (const id of ids) for (const m of doc.nodes[id]?.group?.members ?? []) keep.add(m);
  const nodes = Object.fromEntries(Object.entries(doc.nodes).filter(([id]) => keep.has(id)));
  const edges = Object.fromEntries(Object.entries(doc.edges ?? {}).filter(([, e]) => keep.has(e.a) && keep.has(e.b)));
  return { ...doc, nodes, order: doc.order.filter((id) => keep.has(id)), edges };
}

export async function pack(wsId: Id, format: Pack["format"], name: string, only?: Id[]): Promise<Pack> {
  await loadCanvas(wsId);
  const w = useApp.getState().workspaces.find((x) => x.id === wsId)!;
  const full = useCanvas.getState().canvases[wsId]!.doc;
  const raw = only?.length ? subDoc(full, only) : full;
  const doc = stripDoc(raw, w.dir);
  const notes: Record<Id, string> = {};
  for (const n of Object.values(raw.nodes)) if (n.kind === "note" && !n.note?.path) notes[n.id] = (await readText(noteRel(wsId, n.id))) ?? "";
  const used = new Set(Object.values(raw.nodes).map((n) => n.term?.roleId).filter(Boolean));
  const roles = useApp.getState().roles.filter((r) => used.has(r.id));
  return {
    format,
    version: 1,
    name,
    createdAt: Date.now(),
    doc,
    notes,
    roles,
    ...(format === "orch-workspace" ? { workspace: { icon: w.icon, color: w.color, agentInstructions: w.agentInstructions, background: w.background } } : {}),
  };
}

/** Ids novos para tudo (nós, cabos, ties), trocando em todo o JSON de uma vez. */
function remap(p: Pack): Pack {
  const ids = [...Object.keys(p.doc.nodes), ...Object.keys(p.doc.edges ?? {}), ...Object.keys(p.doc.ties ?? {})];
  if (!ids.length) return p;
  const map = new Map(ids.map((id) => [id, crypto.randomUUID()]));
  const re = new RegExp(`"(${ids.map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})"`, "g");
  const swapped = JSON.parse(JSON.stringify({ doc: p.doc, notes: p.notes }).replace(re, (_m, id: string) => `"${map.get(id)}"`)) as Pick<Pack, "doc" | "notes">;
  return { ...p, ...swapped };
}

export function parsePack(text: string): Pack {
  const p = JSON.parse(text) as Pack;
  if ((p.format !== "orch-blueprint" && p.format !== "orch-workspace") || !p.doc?.nodes || !Array.isArray(p.doc.order)) throw new Error(t("bp.invalid"));
  return { ...p, notes: p.notes ?? {}, roles: Array.isArray(p.roles) ? p.roles : [] };
}

/** Papéis do pacote que ainda não existem (por nome) entram na lista do usuário. */
function mergeRoles(roles: Role[]) {
  const have = useApp.getState().roles;
  for (const r of roles) if (!have.some((h) => h.id === r.id || h.name.toLocaleLowerCase() === r.name.toLocaleLowerCase())) useApp.getState().saveRole(r);
}

/** Coloca o Blueprint no canvas atual, centrado na tela. */
export async function applyBlueprint(p0: Pack) {
  const wsId = useApp.getState().activeWorkspaceId;
  const w = useApp.getState().workspaces.find((x) => x.id === wsId);
  const c = wsId && useCanvas.getState().canvases[wsId];
  if (!w || !c) return;
  const p = remap(p0);
  const doc = resolveDoc(p.doc, w.dir);
  const vis = doc.order.map((id) => doc.nodes[id]!).filter(Boolean);
  const minX = Math.min(...vis.map((n) => n.x));
  const minY = Math.min(...vis.map((n) => n.y));
  const at = clientToWorld(window.innerWidth / 2 - 300, window.innerHeight / 2 - 200) ?? { x: 0, y: 0 };
  for (const n of Object.values(doc.nodes)) {
    n.x += at.x - minX;
    n.y += at.y - minY;
  }
  for (const [id, text] of Object.entries(p.notes)) await writeText(noteRel(wsId, id), text);
  mergeRoles(p.roles);
  useCanvas.getState().commit(wsId, {
    nodes: { ...c.doc.nodes, ...doc.nodes },
    order: [...c.doc.order, ...doc.order],
    edges: { ...c.doc.edges, ...doc.edges },
    ties: { ...c.doc.ties, ...doc.ties },
  });
  toast(t("bp.applied", { name: p.name }));
}

/** Cria um workspace a partir de um .orch. */
export async function importWorkspace(p0: Pack) {
  const dir = (await promptDialog(t("bp.dirPrompt"), "")) ?? "";
  const p = remap(p0);
  const app = useApp.getState();
  const id = app.createWorkspace({ name: p.name, dir: dir.trim(), ...(p.workspace ?? {}) });
  const doc = resolveDoc(p.doc, dir.trim());
  for (const [nid, text] of Object.entries(p.notes)) await writeText(noteRel(id, nid), text);
  await writeJson(`workspaces/${id}/canvas.json`, { version: 1, doc, camera: { x: 0, y: 0, zoom: 1 } });
  mergeRoles(p.roles);
  useApp.getState().setActiveWorkspace(id);
  toast(t("bp.imported", { name: p.name }));
}

async function pickFile(ext: string): Promise<string | null> {
  if (!isTauri) return null;
  const { open } = await import("@tauri-apps/plugin-dialog");
  const r = await open({ multiple: false, filters: [{ name: "ORCH", extensions: [ext, "json"] }] });
  return typeof r === "string" ? r : null;
}

async function saveFile(name: string, ext: string, text: string) {
  if (!isTauri) return;
  const { save } = await import("@tauri-apps/plugin-dialog");
  const path = await save({ defaultPath: `${name.replace(/[\\/:*?"<>|]+/g, "-")}.${ext}`, filters: [{ name: "ORCH", extensions: [ext] }] });
  if (!path) return;
  await writeFile(path, text);
  toast(t("bp.exported", { path }));
}

export async function exportWorkspace() {
  const w = useApp.getState().workspaces.find((x) => x.id === useApp.getState().activeWorkspaceId);
  if (!w) return;
  await saveFile(w.name, "orch", JSON.stringify(await pack(w.id, "orch-workspace", w.name), null, 2));
}

export async function startImportWorkspace() {
  const path = await pickFile("orch");
  if (!path) return;
  try {
    useBlueprints.setState({ open: true, review: parsePack((await readFile(path)) ?? "") });
  } catch (e) {
    toast(String((e as Error).message ?? e));
  }
}

// ---------- telas ----------

export const useBlueprints = create<{ open: boolean; review: Pack | null }>()(() => ({ open: false, review: null }));
export const openBlueprints = () => useBlueprints.setState((s) => ({ open: !s.open, review: null }));

export function BlueprintsHost() {
  const { open, review } = useBlueprints();
  if (!open) return null;
  return review ? <Review p={review} /> : <List />;
}

function Review({ p }: { p: Pack }) {
  const { t } = useTranslation();
  const nodes = Object.values(p.doc.nodes);
  const counts = new Map<string, number>();
  for (const n of nodes) counts.set(n.kind, (counts.get(n.kind) ?? 0) + 1);
  const commands = nodes.filter((n) => n.term).map((n) => `${n.title}: ${n.term!.command || "(shell)"}${n.term!.task ? ` — ${n.term!.task}` : ""}`);
  const ws = p.format === "orch-workspace";
  const cancel = () => useBlueprints.setState({ open: false, review: null });
  const confirm = async () => {
    cancel();
    if (ws) await importWorkspace(p);
    else {
      const dir = await bpDir();
      await fileOp("mkdir", dir).catch(() => {});
      await writeFile(join(dir, `${crypto.randomUUID()}.json`), JSON.stringify(p, null, 2));
      mergeRoles(p.roles);
      toast(t("bp.saved", { name: p.name }));
    }
  };
  return (
    <Dialog
      open
      title={t(ws ? "bp.reviewWorkspace" : "bp.reviewBlueprint", { name: p.name })}
      onClose={cancel}
      width={560}
      footer={
        <>
          <Button variant="ghost" onClick={cancel}>
            {t("common.cancel")}
          </Button>
          <Button variant="signal" onClick={() => void confirm()}>
            {t("bp.import")}
          </Button>
        </>
      }
    >
      <div className="flex gap-2 p-3 mb-3 rounded-md border border-attention/40 bg-[color-mix(in_srgb,var(--orch-attention)_10%,transparent)] text-xs text-fg-2">
        <AlertTriangle size={16} className="text-attention shrink-0" aria-hidden />
        <p>{t("bp.warning")}</p>
      </div>
      <p className="text-xs text-fg-3 mb-1">{[...counts].map(([k, n]) => `${n} × ${t(`canvas.kinds.${k}`)}`).join(" · ") || t("bp.emptyPack")}</p>
      {commands.length > 0 && (
        <>
          <h3 className="mt-3 mb-1 text-2xs uppercase tracking-wider text-fg-3">{t("bp.commands")}</h3>
          <pre className="max-h-48 overflow-auto p-2 rounded-md bg-bg text-[11px] font-mono text-fg-2 whitespace-pre-wrap">{commands.join("\n")}</pre>
        </>
      )}
      {p.roles.length > 0 && (
        <p className="mt-3 text-xs text-fg-3">
          {t("bp.roles")}: {p.roles.map((r) => r.name).join(", ")}
        </p>
      )}
    </Dialog>
  );
}

/** Blueprints salvos em ~/.orch/blueprints, mais novos primeiro. */
export async function listBlueprints(): Promise<{ path: string; p: Pack }[]> {
  const dir = await bpDir();
  const out: { path: string; p: Pack }[] = [];
  for (const e of await listDir(dir).catch(() => [])) {
    if (e.dir || !e.name.endsWith(".json")) continue;
    try {
      out.push({ path: e.path, p: parsePack((await readFile(e.path)) ?? "") });
    } catch {
      /* arquivo estranho: ignora */
    }
  }
  return out.sort((a, b) => b.p.createdAt - a.p.createdAt);
}

function List() {
  const { t } = useTranslation();
  const [items, setItems] = useState<{ path: string; p: Pack }[] | null>(null);
  const [tick, setTick] = useState(0);
  const [q, setQ] = useState("");
  const close = () => useBlueprints.setState({ open: false });
  const shown = (items ?? []).filter(({ p }) => !q.trim() || `${p.name} ${p.description ?? ""}`.toLowerCase().includes(q.trim().toLowerCase()));

  useEffect(() => {
    void listBlueprints().then(setItems);
  }, [tick]);

  const saveCurrent = async (selectionOnly = false) => {
    const wsId = useApp.getState().activeWorkspaceId;
    const w = useApp.getState().workspaces.find((x) => x.id === wsId);
    if (!w) return;
    const sel = selectionOnly ? useCanvas.getState().canvases[w.id]?.selection ?? [] : undefined;
    if (selectionOnly && !sel?.length) return toast(t("bp.noSelection"));
    const name = (await promptDialog(t("bp.name"), w.name))?.trim();
    if (!name) return;
    const description = (await promptDialog(t("bp.description"), ""))?.trim() || undefined;
    const dir = await bpDir();
    await fileOp("mkdir", dir).catch(() => {});
    await writeFile(join(dir, `${crypto.randomUUID()}.json`), JSON.stringify({ ...(await pack(w.id, "orch-blueprint", name, sel)), description }, null, 2));
    toast(t("bp.saved", { name }));
    setTick((n) => n + 1);
  };
  const rename = async (path: string, p: Pack) => {
    const name = (await promptDialog(t("bp.name"), p.name))?.trim();
    if (!name) return;
    const description = (await promptDialog(t("bp.description"), p.description ?? ""))?.trim() || undefined;
    await writeFile(path, JSON.stringify({ ...p, name, description }, null, 2));
    setTick((n) => n + 1);
  };
  /** Substitui o conteúdo pelo canvas atual (mantém nome e descrição). */
  const update = async (path: string, p: Pack) => {
    const wsId = useApp.getState().activeWorkspaceId;
    if (!wsId || !(await confirmDialog(t("bp.confirmUpdate", { name: p.name, now: p.doc.order.length })))) return;
    const next = await pack(wsId, "orch-blueprint", p.name);
    await writeFile(path, JSON.stringify({ ...next, description: p.description }, null, 2));
    toast(t("bp.updated", { name: p.name, before: p.doc.order.length, after: next.doc.order.length }));
    setTick((n) => n + 1);
  };
  const importBp = async () => {
    const path = await pickFile("json");
    if (!path) return;
    try {
      useBlueprints.setState({ review: parsePack((await readFile(path)) ?? "") });
    } catch (e) {
      toast(String((e as Error).message ?? e));
    }
  };

  return (
    <Dialog
      open
      title={t("bp.title")}
      onClose={close}
      width={560}
      footer={
        <>
          <Button variant="ghost" onClick={() => void importBp()}>
            <Upload size={14} /> {t("bp.importFile")}
          </Button>
          <Button variant="secondary" onClick={() => void saveCurrent(true)}>
            {t("bp.saveSelection")}
          </Button>
          <Button variant="signal" onClick={() => void saveCurrent()}>
            <LayoutTemplate size={14} /> {t("bp.saveCurrent")}
          </Button>
        </>
      }
    >
      {items && items.length > 3 && (
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("bp.search")} aria-label={t("bp.search")} className="w-full h-8 px-2 mb-2 rounded-md bg-bg border border-line text-sm outline-none focus:border-signal" />
      )}
      {items && !items.length && <p className="text-sm text-fg-3">{t("bp.empty")}</p>}
      <div className="flex flex-col gap-1 max-h-[60vh] overflow-y-auto">
        {shown.map(({ path, p }) => (
          <div key={path} className="flex items-center gap-2 p-2 rounded-md border border-line">
            <button type="button" autoFocus={items?.[0]?.path === path} onClick={() => (close(), void applyBlueprint(p))} className="flex-1 min-w-0 text-left focus-visible:outline-2 focus-visible:outline-signal rounded-sm">
              <span className="block text-sm truncate">{p.name}</span>
              <span className="block text-2xs text-fg-3">
                {p.description ? `${p.description} · ` : ""}
                {t("bp.nodes", { n: p.doc.order.length })} · {new Date(p.createdAt).toLocaleDateString()}
              </span>
            </button>
            <button type="button" aria-label={t("bp.rename")} title={t("bp.rename")} onClick={() => void rename(path, p)} className="size-7 grid place-items-center rounded-md hover:bg-surface-2">
              <Pencil size={14} />
            </button>
            <button type="button" aria-label={t("bp.update")} title={t("bp.update")} onClick={() => void update(path, p)} className="size-7 grid place-items-center rounded-md hover:bg-surface-2">
              <RefreshCw size={14} />
            </button>
            <button type="button" aria-label={t("bp.export")} title={t("bp.export")} onClick={() => void saveFile(p.name, "json", JSON.stringify(p, null, 2))} className="size-7 grid place-items-center rounded-md hover:bg-surface-2">
              <Download size={14} />
            </button>
            <button
              type="button"
              aria-label={t("common.delete")}
              title={t("common.delete")}
              onClick={() => void confirmDialog(t("bp.confirmDelete", { name: p.name }), { danger: true }).then(async (ok) => ok && (await fileOp("remove", path), setTick((n) => n + 1)))}
              className="size-7 grid place-items-center rounded-md hover:bg-surface-2 hover:text-danger"
            >
              <Trash2 size={14} />
            </button>
          </div>
        ))}
      </div>
    </Dialog>
  );
}
