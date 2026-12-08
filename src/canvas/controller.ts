/**
 * Ações do canvas, chamadas por atalhos, menus e botões.
 * Ficam fora dos componentes para que todos usem exatamente a mesma lógica.
 */
import { invoke } from "@tauri-apps/api/core";
import i18n from "@/core/i18n";
import type { Camera, CanvasDoc, CanvasNode, DrawConfig, Id, NodeKind } from "@/core/model";
import { isTauri } from "@/core/storage";
import { toast } from "@/design/ui/Toast";
import { savePastedImage, titleFromText, useNotes } from "@/notes/noteStore";
import { presetById } from "@/terminals/presets";
import * as org from "./organize";
import { GRID } from "@/core/model";
import { useApp } from "@/state/appStore";
import { useCanvas } from "@/state/canvasStore";
import { promptDialog } from "@/design/ui/Dialog";
import { type Point, boundsOf, clampZoom, fitBounds, screenToWorld, zoomAt } from "./camera";
import * as ops from "./ops";
import { applyDefaults, terminalDefaults } from "./defaults";
import { stepWidth, useDraw } from "./draw/drawStore";

/** Tamanho atual do viewport (atualizado pelo CanvasView). */
export const viewport = { w: 1200, h: 800 };

function active() {
  const wsId = useApp.getState().activeWorkspaceId;
  if (!wsId) return null;
  const c = useCanvas.getState().canvases[wsId];
  return c ? { wsId, c } : null;
}

const store = () => useCanvas.getState();

export function undo() {
  const a = active();
  if (a) store().undo(a.wsId);
}

export function redo() {
  const a = active();
  if (a) store().redo(a.wsId);
}

export function deleteSelection() {
  const a = active();
  if (!a || a.c.selection.length === 0) return;
  // Apagar a squad apaga os membros (dissolver é que devolve os terminais ao canvas).
  const ids = a.c.selection.flatMap((id) => [id, ...(a.c.doc.nodes[id]?.squad?.members ?? [])]);
  store().commit(a.wsId, ops.removeNodes(a.c.doc, ids));
}

export function duplicateSelection() {
  const a = active();
  if (!a || a.c.selection.length === 0) return;
  const r = ops.duplicate(a.c.doc, a.c.selection);
  store().commit(a.wsId, r.doc);
  store().setSelection(a.wsId, r.ids);
}

export function selectAll() {
  const a = active();
  if (a) store().setSelection(a.wsId, [...a.c.doc.order]);
}

export function deselect() {
  const a = active();
  if (a) store().setSelection(a.wsId, []);
}

export function nudge(dx: number, dy: number, fine: boolean) {
  const a = active();
  if (!a || a.c.selection.length === 0) return;
  const step = fine ? 1 : GRID;
  store().commit(a.wsId, ops.nudge(a.c.doc, a.c.selection, dx * step, dy * step));
}

export function bringToFront() {
  const a = active();
  if (a && a.c.selection.length) store().commit(a.wsId, ops.bringToFront(a.c.doc, a.c.selection));
}

export function sendToBack() {
  const a = active();
  if (a && a.c.selection.length) store().commit(a.wsId, ops.sendToBack(a.c.doc, a.c.selection));
}

export function toggleLock(ids?: Id[]) {
  const a = active();
  if (!a) return;
  const target = org.expandGroups(a.c.doc, ids ?? a.c.selection);
  if (!target.length) return;
  const lock = !target.every((id) => a.c.doc.nodes[id]?.locked);
  store().commit(
    a.wsId,
    ops.updateNodes(a.c.doc, target, (n) => ({ ...n, locked: lock || undefined })),
  );
}

export async function renameNode(id?: Id) {
  const a = active();
  const nodeId = id ?? a?.c.selection[0];
  if (!a || !nodeId) return;
  const node = a.c.doc.nodes[nodeId];
  if (!node) return;
  const name = await promptDialog(i18n.t("canvas.renamePrompt"), node.title);
  if (name == null || name.trim() === "" || name === node.title) return;
  const cur = store().canvases[a.wsId];
  if (cur)
    store().commit(
      a.wsId,
      ops.updateNodes(cur.doc, [nodeId], (n) => ({
        ...n,
        title: name.trim(),
        // Nome dado à mão: a nota para de se renomear pelo primeiro título.
        ...(n.kind === "note" ? { note: { ...n.note, fixedTitle: true } } : {}),
      })),
    );
}

// ---------- câmera ----------

export function setCamera(cam: Camera) {
  const a = active();
  if (a) store().setCamera(a.wsId, cam);
}

export function zoomBy(factor: number) {
  const a = active();
  if (!a) return;
  setCamera(zoomAt(a.c.camera, { x: viewport.w / 2, y: viewport.h / 2 }, a.c.camera.zoom * factor));
}

export function zoomReset() {
  const a = active();
  if (a) setCamera(zoomAt(a.c.camera, { x: viewport.w / 2, y: viewport.h / 2 }, 1));
}

export function zoomToFit() {
  const a = active();
  if (!a) return;
  const b = boundsOf(a.c.doc.order.map((id) => ops.nodeRect(a.c.doc.nodes[id]!)));
  if (b) setCamera(fitBounds(b, viewport.w, viewport.h));
}

export function zoomToSelection() {
  const a = active();
  if (!a) return;
  const rects = a.c.selection
    .map((id) => a.c.doc.nodes[id])
    .filter(Boolean)
    .map((n) => ops.nodeRect(n!));
  const b = boundsOf(rects);
  if (b) setCamera(fitBounds(b, viewport.w, viewport.h, 80, 1.5));
  else zoomToFit();
}

/** Centraliza um nó sem mudar o zoom (ou aproximando se estiver muito longe). */
export function focusNode(id: Id) {
  const a = active();
  const n = a?.c.doc.nodes[id];
  if (!a || !n) return;
  const zoom = clampZoom(Math.max(a.c.camera.zoom, 0.6));
  setCamera({
    zoom,
    x: viewport.w / 2 - (n.x + n.w / 2) * zoom,
    y: viewport.h / 2 - (n.y + n.h / 2) * zoom,
  });
}

export function cycleNode(dir: 1 | -1) {
  const a = active();
  if (!a || a.c.doc.order.length === 0) return;
  // Ordem de leitura: de cima para baixo, da esquerda para a direita.
  const list = a.c.doc.order.map((id) => a.c.doc.nodes[id]!).sort((p, q) => p.y - q.y || p.x - q.x);
  const cur = list.findIndex((n) => n.id === a.c.selection[0]);
  const next = list[(cur + dir + list.length) % list.length]!;
  store().setSelection(a.wsId, [next.id]);
  focusNode(next.id);
}

/** Cria um nó no centro da tela (usado pelo menu "Adicionar" e pela paleta no futuro). */
export function addNodeAt(
  kind: Exclude<NodeKind, "group" | "file">,
  screen?: { x: number; y: number },
) {
  const a = active();
  if (!a) return;
  const p = screenToWorld(a.c.camera, screen ?? { x: viewport.w / 2, y: viewport.h / 2 });
  const size = ops.makeNode(kind, { x: 0, y: 0 }, "");
  const x = screen ? p.x : p.x - size.w / 2;
  const y = screen ? p.y : p.y - size.h / 2;
  let node = ops.makeNode(kind, { x, y }, defaultTitle(kind, a.c.doc));
  if (kind === "text") node.text = { content: "", size: 20 };
  if (kind === "binder") node.binder = { pages: [] };
  if (kind === "drawing") {
    const d = useDraw.getState();
    node.draw = { shape: d.shape === "pen" || d.shape === "line" || d.shape === "arrow" ? "rect" : d.shape, stroke: d.stroke, width: d.width, fill: d.fill, radius: d.radius };
  }
  node = applyDefaults(node);
  store().commit(a.wsId, ops.addNode(a.c.doc, node));
  store().setSelection(a.wsId, [node.id]);
}

export function defaultTitle(
  kind: NodeKind,
  doc: { nodes: Record<string, { kind: NodeKind }> },
): string {
  const base = i18n.t(`canvas.kinds.${kind}`);
  const count = Object.values(doc.nodes).filter((n) => n.kind === kind).length;
  return count === 0 ? base : `${base} ${count + 1}`;
}

// ---------- organizar (passo 3) ----------

export function groupSelection() {
  const a = active();
  if (!a) return;
  const ids = a.c.selection.filter((id) => a.c.doc.nodes[id]?.kind !== "group");
  const count = Object.values(a.c.doc.nodes).filter((n) => n.kind === "group").length;
  const r = org.makeGroup(a.c.doc, ids, `${i18n.t("canvas.kinds.group")} ${count + 1}`);
  if (!r.id) return;
  store().commit(a.wsId, r.doc);
  store().setSelection(a.wsId, [r.id]);
}

export function ungroupSelection() {
  const a = active();
  if (!a) return;
  const r = org.ungroup(a.c.doc, a.c.selection);
  if (!r.members.length) return;
  store().commit(a.wsId, r.doc);
  store().setSelection(a.wsId, r.members);
}

export function alignSelection(how: org.Align) {
  const a = active();
  if (a) store().commit(a.wsId, org.align(a.c.doc, a.c.selection, how));
}

export function distributeSelection(axis: "x" | "y") {
  const a = active();
  if (a) store().commit(a.wsId, org.distribute(a.c.doc, a.c.selection, axis));
}

let tidyState = { key: "", i: -1 };
/** Tidy: cada chamada seguida na mesma seleção passa para o próximo layout (grade → linha → coluna). */
export function tidySelection() {
  const a = active();
  if (!a) return;
  const ids = a.c.selection.length >= 2 ? a.c.selection : a.c.doc.order;
  const key = [...ids].sort().join("|");
  tidyState =
    key === tidyState.key ? { key, i: (tidyState.i + 1) % org.TIDY_ORDER.length } : { key, i: 0 };
  const layout = org.TIDY_ORDER[tidyState.i]!;
  store().commit(a.wsId, org.tidy(a.c.doc, ids, layout));
  toast(i18n.t(`canvas.tidy.${layout}`), undefined, 1500);
}

// ---------- copiar / colar ----------

/** Última posição do ponteiro no canvas (tela), atualizada pelo CanvasView. */
export const pointer = { x: 0, y: 0, inside: false, moved: true };
let lastPaste: Point | null = null;

/**
 * JSON dos nós selecionados para a área de transferência. Síncrono (o evento `copy` exige):
 * o texto das notas já abertas vai junto; as outras levam a referência ao arquivo de origem.
 */
function payloadFor(wsId: Id, doc: CanvasDoc, ids: Id[]) {
  const p = org.copyPayload(doc, ids);
  const notes = useNotes.getState().notes;
  p.nodes = p.nodes.map((n) => {
    if (n.kind !== "note") return n;
    const live = notes[n.id];
    return live?.loaded
      ? { ...n, note: { ...n.note, seedText: live.text, copyFrom: undefined } }
      : {
          ...n,
          note: { ...n.note, copyFrom: n.note?.copyFrom ?? { wsId, id: n.id, path: n.note?.path } },
        };
  });
  return p;
}

export function copySelection(cut = false): string | null {
  const a = active();
  if (!a || !a.c.selection.length) return null;
  const json = JSON.stringify(payloadFor(a.wsId, a.c.doc, a.c.selection));
  if (cut) deleteSelection();
  return json;
}

function pastePoint(c: { camera: Camera }): Point {
  if (pointer.inside && pointer.moved) {
    pointer.moved = false;
    lastPaste = screenToWorld(c.camera, pointer);
  } else if (lastPaste) {
    lastPaste = { x: lastPaste.x + GRID * 2, y: lastPaste.y + GRID * 2 };
  } else {
    lastPaste = screenToWorld(c.camera, { x: viewport.w / 2 - 160, y: viewport.h / 2 - 120 });
  }
  return lastPaste;
}

/** Cola o que estiver na área de transferência: nós do ORCH, imagem ou texto (vira nota). */
export async function pasteClipboard(data: { text: string; image?: Blob }) {
  const a = active();
  if (!a) return;
  const at = pastePoint(a.c);
  const payload = org.parsePayload(data.text);
  if (payload) {
    const r = org.pasteNodes(a.c.doc, payload.nodes, at, payload.edges);
    store().commit(a.wsId, r.doc);
    store().setSelection(a.wsId, r.ids);
    return;
  }
  if (data.image) {
    const path = await savePastedImage(a.wsId, { path: "abs" }, data.image);
    if (path)
      addNodes(a.wsId, [{ kind: "file", title: i18n.t("canvas.pastedImage"), file: { path } }], at);
    return;
  }
  const text = data.text.trim();
  if (text)
    addNodes(
      a.wsId,
      [
        {
          kind: "note",
          title: titleFromText(text) || i18n.t("canvas.kinds.note"),
          note: { seedText: data.text },
        },
      ],
      at,
    );
}

type NewNode = Pick<CanvasNode, "kind" | "title"> & Partial<CanvasNode>;

/** Cria vários nós lado a lado a partir de `at` (mundo). */
export function addNodes(wsId: Id, list: NewNode[], at: Point) {
  const c = store().canvases[wsId];
  if (!c || !list.length) return;
  let doc = c.doc;
  let x = at.x;
  const ids: Id[] = [];
  for (const spec of list) {
    const base = ops.makeNode(spec.kind, { x, y: at.y }, spec.title);
    const node: CanvasNode = {
      ...base,
      ...spec,
      id: base.id,
      x: base.x,
      y: base.y,
      w: spec.w ?? base.w,
      h: spec.h ?? base.h,
    };
    doc = ops.addNode(doc, node);
    ids.push(node.id);
    x += node.w + GRID * 2;
  }
  store().commit(wsId, doc);
  store().setSelection(wsId, ids);
}

/** Arquivos/pastas soltos no canvas ou escolhidos no menu: pasta → árvore, .md/.txt → nota, resto → arquivo. */
export async function addPaths(paths: string[], screen?: Point) {
  const a = active();
  if (!a || !paths.length) return;
  const infos = isTauri
    ? await invoke<{ kind: string; ext: string; name: string }[]>("fs_stat", { paths })
    : paths.map((p) => ({
        kind: "file",
        ext: (/\.([^.]+)$/.exec(p)?.[1] ?? "").toLowerCase(),
        name: p,
      }));
  const list: NewNode[] = [];
  paths.forEach((path, i) => {
    const f = infos[i]!;
    if (f.kind === "missing") return;
    if (f.kind === "dir") list.push({ kind: "fileTree", title: f.name || path, file: { path } });
    else if (["md", "markdown", "txt"].includes(f.ext))
      list.push({ kind: "note", title: f.name, note: { path, mode: "view" } });
    else list.push({ kind: "file", title: f.name, file: { path } });
  });
  const at = screenToWorld(
    a.c.camera,
    screen ?? { x: viewport.w / 2 - 160, y: viewport.h / 2 - 120 },
  );
  addNodes(a.wsId, list, at);
}

export async function pickFilesToAdd(screen?: Point) {
  if (!isTauri) return;
  const { open } = await import("@tauri-apps/plugin-dialog");
  const r = await open({ multiple: true, directory: false });
  const paths = Array.isArray(r) ? r : r ? [r] : [];
  if (paths.length) await addPaths(paths, screen);
}

export async function pickFolderToAdd(screen?: Point) {
  if (!isTauri) return;
  const { open } = await import("@tauri-apps/plugin-dialog");
  const r = await open({ directory: true });
  if (typeof r === "string") await addPaths([r], screen);
}

/** Terminal já com um preset escolhido (pula o Quick Start). */
export function addTerminalPreset(presetId: string, screen?: Point) {
  const a = active();
  if (!a) return;
  const p = presetById(presetId);
  const at = screenToWorld(
    a.c.camera,
    screen ?? { x: viewport.w / 2 - 320, y: viewport.h / 2 - 200 },
  );
  addNodes(
    a.wsId,
    [
      {
        kind: "terminal",
        title: p.label,
        color: p.color,
        term: {
          preset: p.id,
          command: p.command,
          cwd: "",
          env: { kind: "local", target: "" },
          fontSize: 13,
          ...terminalDefaults(),
        },
      },
    ],
    at,
  );
}

/**
 * Terminal comum (shell local) que já digita um comando ao abrir. Usado pela loja de skills:
 * o comando roda à vista, no canvas, e o usuário pode acompanhar e cancelar.
 */
export function addCommandTerminal(title: string, command: string, cwd = "") {
  const a = active();
  if (!a) return false;
  const at = screenToWorld(a.c.camera, { x: viewport.w / 2 - 320, y: viewport.h / 2 - 200 });
  addNodes(
    a.wsId,
    [
      {
        kind: "terminal",
        title,
        term: { preset: "shell", command, cwd, env: { kind: "local", target: "" }, fontSize: 13, ...terminalDefaults() },
      },
    ],
    at,
  );
  return true;
}

// ---------- coordenadas ----------

/** Ponto da tela (clientX/Y) → mundo, usando o viewport e a câmera do workspace ativo. */
export function clientToWorld(clientX: number, clientY: number): Point | null {
  const a = active();
  const el = document.querySelector<HTMLElement>("[data-canvas-viewport]");
  if (!a || !el) return null;
  const r = el.getBoundingClientRect();
  return screenToWorld(a.c.camera, { x: clientX - r.left, y: clientY - r.top });
}

// ---------- desenho ----------

/** Aplica um estilo aos desenhos selecionados (paleta, menu). */
export function patchSelectedDrawings(p: Partial<DrawConfig>) {
  const a = active();
  if (!a) return;
  const ids = a.c.selection.filter((id) => a.c.doc.nodes[id]?.kind === "drawing");
  if (!ids.length) return;
  store().commit(a.wsId, ops.updateNodes(a.c.doc, ids, (n) => (n.draw ? { ...n, draw: { ...n.draw, ...p } } : n)));
}

/** [ e ]: traço mais fino/grosso na ferramenta e nos desenhos selecionados. */
export function stepDrawWidth(dir: 1 | -1) {
  const a = active();
  const sel = a ? a.c.selection.map((id) => a.c.doc.nodes[id]).filter((n) => n?.kind === "drawing") : [];
  const base = sel[0]?.draw?.width ?? useDraw.getState().width;
  const width = stepWidth(base, dir);
  useDraw.getState().set({ width });
  patchSelectedDrawings({ width });
  toast(i18n.t("draw.widthToast", { width }), undefined, 900);
}

// ---------- binders ----------

/** Selecionar notas → "Colocar em Binder". */
export function binderSelection() {
  const a = active();
  if (!a) return;
  const notes = a.c.selection.filter((id) => a.c.doc.nodes[id]?.kind === "note");
  if (!notes.length) return;
  const count = Object.values(a.c.doc.nodes).filter((n) => n.kind === "binder").length;
  const title = `${i18n.t("canvas.kinds.binder")} ${count + 1}`;
  const r = org.makeBinder(a.c.doc, notes, title);
  if (!r.id) return;
  store().commit(a.wsId, r.doc);
  store().setSelection(a.wsId, [r.id]);
}

/** Troca a página visível (não entra no desfazer). */
export function setBinderPage(wsId: Id, binderId: Id, page: Id) {
  const c = store().canvases[wsId];
  const b = c?.doc.nodes[binderId];
  if (!c || !b?.binder || b.binder.active === page) return;
  store().setDoc(wsId, ops.updateNodes(c.doc, [binderId], (n) => ({ ...n, binder: { ...n.binder!, active: page } })));
}

export function moveBinderPage(wsId: Id, binderId: Id, page: Id, index: number) {
  const c = store().canvases[wsId];
  if (c) store().commit(wsId, org.reorderPage(c.doc, binderId, page, index));
}

/** Arrastar a aba para fora: a nota volta para o canvas onde foi solta. */
export function releaseBinderPage(wsId: Id, binderId: Id, page: Id, at: Point) {
  const c = store().canvases[wsId];
  if (!c) return;
  store().commit(wsId, org.removeFromBinder(c.doc, binderId, page, at));
  store().setSelection(wsId, [page]);
}

/** Nova página (nota vazia) dentro do binder. */
export function addBinderPage(wsId: Id, binderId: Id) {
  const c = store().canvases[wsId];
  const b = c?.doc.nodes[binderId];
  if (!c || !b) return;
  const note = applyDefaults(ops.makeNode("note", { x: b.x, y: b.y }, defaultTitle("note", c.doc)));
  store().commit(wsId, org.addToBinder(ops.addNode(c.doc, note), binderId, [note.id]));
}
