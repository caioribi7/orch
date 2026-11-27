/**
 * Texto das notas. Cada nota é um arquivo .md:
 *   - padrão:  ~/.orch/workspaces/<ws>/notes/<id>.md
 *   - externo: o caminho absoluto em `node.note.path` (um .md/.txt do projeto)
 *
 * O texto fica num store separado do canvas (não infla o canvas.json nem o desfazer do canvas;
 * o editor tem o próprio desfazer). Gravação com debounce e flush ao trocar/fechar.
 */
import { convertFileSrc, invoke } from "@tauri-apps/api/core";
import { create } from "zustand";
import type { CanvasNode, Id, NoteConfig } from "@/core/model";
import { debounced, isTauri, readText, storageRoot, writeText } from "@/core/storage";
import { useCanvas } from "@/state/canvasStore";

export interface NoteState {
  text: string;
  loaded: boolean;
  error?: string;
}

export const useNotes = create<{ notes: Record<Id, NoteState> }>()(() => ({ notes: {} }));

export const noteRel = (wsId: Id, id: Id) => `workspaces/${wsId}/notes/${id}.md`;
export const assetsRel = (wsId: Id) => `workspaces/${wsId}/notes/assets`;

let rootCache: string | null = null;
export async function orchRoot(): Promise<string> {
  rootCache ??= (await storageRoot()).replace(/\\/g, "/");
  return rootCache;
}

/** Pasta onde a nota mora (para resolver imagens relativas). */
export async function noteDir(wsId: Id, cfg: NoteConfig | undefined): Promise<string> {
  if (cfg?.path) return cfg.path.replace(/\\/g, "/").replace(/\/[^/]*$/, "");
  return `${await orchRoot()}/workspaces/${wsId}/notes`;
}

async function readFile(wsId: Id, id: Id, cfg: NoteConfig | undefined): Promise<string | null> {
  if (cfg?.path) return isTauri ? invoke<string | null>("fs_read_text", { path: cfg.path }) : null;
  return readText(noteRel(wsId, id));
}

async function writeFile(wsId: Id, id: Id, cfg: NoteConfig | undefined, text: string) {
  if (cfg?.path) {
    if (isTauri) await invoke("fs_write_text", { path: cfg.path, contents: text });
    return;
  }
  await writeText(noteRel(wsId, id), text);
}

const set = (id: Id, s: Partial<NoteState>) =>
  useNotes.setState((st) => ({ notes: { ...st.notes, [id]: { text: "", loaded: false, ...st.notes[id], ...s } } }));

function nodeOf(wsId: Id, id: Id): CanvasNode | undefined {
  return useCanvas.getState().canvases[wsId]?.doc.nodes[id];
}

/** Troca a config da nota sem entrar no desfazer (ex.: limpar o seedText depois de gravar). */
function patchNoteSilently(wsId: Id, id: Id, patch: Partial<NoteConfig>) {
  const c = useCanvas.getState().canvases[wsId];
  const n = c?.doc.nodes[id];
  if (!c || !n) return;
  const note = { ...n.note, ...patch };
  for (const k of Object.keys(patch) as (keyof NoteConfig)[]) if (patch[k] === undefined) delete note[k];
  useCanvas.getState().setDoc(wsId, { ...c.doc, nodes: { ...c.doc.nodes, [id]: { ...n, note } } });
}

const loading = new Set<Id>();

export async function loadNote(wsId: Id, id: Id, force = false) {
  if (loading.has(id) || (!force && useNotes.getState().notes[id]?.loaded)) return;
  loading.add(id);
  try {
    const cfg = nodeOf(wsId, id)?.note;
    let text = await readFile(wsId, id, cfg);
    if (text == null && cfg?.seedText != null) text = cfg.seedText;
    if (text == null && cfg?.copyFrom) {
      const src = cfg.copyFrom;
      const live = useNotes.getState().notes[src.id];
      text = live?.loaded ? live.text : await readFile(src.wsId ?? wsId, src.id, { path: src.path });
    }
    if (cfg?.seedText != null || cfg?.copyFrom) {
      if (text != null) await writeFile(wsId, id, cfg, text);
      patchNoteSilently(wsId, id, { seedText: undefined, copyFrom: undefined });
    }
    set(id, { text: text ?? "", loaded: true, error: undefined });
  } catch (e) {
    set(id, { loaded: true, error: String(e) });
  } finally {
    loading.delete(id);
  }
}

const savers = new Map<Id, ReturnType<typeof debounced<[]>>>();

/** Atualiza o texto (do editor) e agenda a gravação. Também atualiza o título automático. */
export function setNoteText(wsId: Id, id: Id, text: string) {
  set(id, { text });
  let s = savers.get(id);
  if (!s) {
    s = debounced(() => {
      const cfg = nodeOf(wsId, id)?.note;
      const t = useNotes.getState().notes[id]?.text ?? "";
      void writeFile(wsId, id, cfg, t).catch((e) => set(id, { error: String(e) }));
    }, 400);
    savers.set(id, s);
  }
  s();
  autoTitle(wsId, id, text);
}

export function flushNotes() {
  for (const s of savers.values()) s.flush();
}

/** Título automático: a primeira linha com texto, sem marcação de título. */
export function titleFromText(text: string): string {
  // Imagens e links não viram título: ![](x.png) some, [texto](url) vira "texto".
  const strip = (l: string) => l.replace(/!\[[^\]]*\]\([^)]*\)/g, "").replace(/\[([^\]]*)\]\([^)]*\)/g, "$1");
  const line = text.split(/\r?\n/).map(strip).find((l) => l.trim()) ?? "";
  return line
    .replace(/^\s*#{1,6}\s+/, "")
    .replace(/^\s*[-*+>]\s+/, "")
    .replace(/[*_`~]/g, "")
    .trim()
    .slice(0, 48);
}

function autoTitle(wsId: Id, id: Id, text: string) {
  const n = nodeOf(wsId, id);
  if (!n || n.note?.fixedTitle || n.note?.path) return;
  const title = titleFromText(text);
  if (!title || title === n.title) return;
  const c = useCanvas.getState().canvases[wsId]!;
  useCanvas.getState().setDoc(wsId, { ...c.doc, nodes: { ...c.doc.nodes, [id]: { ...n, title } } });
}

/** Texto atual de uma nota (para copiar/duplicar). Lê do disco se ainda não carregou. */
export async function noteText(wsId: Id, id: Id): Promise<string> {
  const s = useNotes.getState().notes[id];
  if (s?.loaded) return s.text;
  const n = nodeOf(wsId, id);
  return n?.note?.seedText ?? (await readFile(wsId, id, n?.note)) ?? "";
}

/** "Salvar como…": copia o texto para um .md escolhido e passa a nota a apontar para ele. */
export async function moveNoteTo(wsId: Id, id: Id, path: string) {
  const text = await noteText(wsId, id);
  await invoke("fs_write_text", { path, contents: text });
  const c = useCanvas.getState().canvases[wsId];
  const n = c?.doc.nodes[id];
  if (!c || !n) return;
  const name = path.replace(/\\/g, "/").split("/").pop() ?? n.title;
  useCanvas.getState().commit(wsId, { ...c.doc, nodes: { ...c.doc.nodes, [id]: { ...n, title: name, note: { ...n.note, path } } } });
  set(id, { text, loaded: true });
}

/** Grava uma imagem colada e devolve o caminho a usar no Markdown. */
export async function savePastedImage(wsId: Id, cfg: NoteConfig | undefined, blob: Blob): Promise<string | null> {
  if (!isTauri) return null;
  const ext = blob.type === "image/jpeg" ? "jpg" : blob.type === "image/gif" ? "gif" : blob.type === "image/webp" ? "webp" : "png";
  const name = `${crypto.randomUUID().slice(0, 8)}.${ext}`;
  const base64 = await blobToBase64(blob);
  const abs = await invoke<string>("storage_write_bytes", { path: `${assetsRel(wsId)}/${name}`, base64 });
  // Nota padrão: caminho relativo (a pasta da nota é a mesma). Externa: caminho absoluto.
  return cfg?.path ? abs.replace(/\\/g, "/") : `assets/${name}`;
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).replace(/^data:[^,]*,/, ""));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

const allowed = new Set<string>();
/** Libera um arquivo/pasta de fora do ~/.orch para o WebView exibir. */
export async function allowAsset(path: string) {
  if (!isTauri || allowed.has(path)) return;
  allowed.add(path);
  await invoke("asset_allow", { path }).catch(() => allowed.delete(path));
}

/** URL que o WebView consegue abrir para um arquivo local. */
export function fileUrl(absPath: string): string {
  return isTauri ? convertFileSrc(absPath) : absPath;
}

export const isAbsolutePath = (p: string) => /^([a-zA-Z]:[\\/]|\/|\\\\)/.test(p);
