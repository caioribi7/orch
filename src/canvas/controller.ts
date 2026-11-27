/**
 * Ações do canvas, chamadas por atalhos, menus e botões.
 * Ficam fora dos componentes para que todos usem exatamente a mesma lógica.
 */
import i18n from "@/core/i18n";
import type { Camera, Id, NodeKind } from "@/core/model";
import { GRID } from "@/core/model";
import { useApp } from "@/state/appStore";
import { useCanvas } from "@/state/canvasStore";
import { promptDialog } from "@/design/ui/Dialog";
import { boundsOf, clampZoom, fitBounds, screenToWorld, zoomAt } from "./camera";
import * as ops from "./ops";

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
  store().commit(a.wsId, ops.removeNodes(a.c.doc, a.c.selection));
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
  const target = ids ?? a.c.selection;
  if (!target.length) return;
  const lock = !target.every((id) => a.c.doc.nodes[id]?.locked);
  store().commit(a.wsId, ops.updateNodes(a.c.doc, target, (n) => ({ ...n, locked: lock || undefined })));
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
  if (cur) store().commit(a.wsId, ops.updateNodes(cur.doc, [nodeId], (n) => ({ ...n, title: name.trim() })));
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
  const b = boundsOf(Object.values(a.c.doc.nodes).map(ops.nodeRect));
  if (b) setCamera(fitBounds(b, viewport.w, viewport.h));
}

export function zoomToSelection() {
  const a = active();
  if (!a) return;
  const rects = a.c.selection.map((id) => a.c.doc.nodes[id]).filter(Boolean).map((n) => ops.nodeRect(n!));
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
  setCamera({ zoom, x: viewport.w / 2 - (n.x + n.w / 2) * zoom, y: viewport.h / 2 - (n.y + n.h / 2) * zoom });
}

export function cycleNode(dir: 1 | -1) {
  const a = active();
  if (!a || a.c.doc.order.length === 0) return;
  // Ordem de leitura: de cima para baixo, da esquerda para a direita.
  const list = Object.values(a.c.doc.nodes).sort((p, q) => p.y - q.y || p.x - q.x);
  const cur = list.findIndex((n) => n.id === a.c.selection[0]);
  const next = list[(cur + dir + list.length) % list.length]!;
  store().setSelection(a.wsId, [next.id]);
  focusNode(next.id);
}

/** Cria um nó no centro da tela (usado pelo menu "Adicionar" e pela paleta no futuro). */
export function addNodeAt(kind: Exclude<NodeKind, "group" | "file">, screen?: { x: number; y: number }) {
  const a = active();
  if (!a) return;
  const p = screenToWorld(a.c.camera, screen ?? { x: viewport.w / 2, y: viewport.h / 2 });
  const size = ops.makeNode(kind, { x: 0, y: 0 }, "");
  const x = screen ? p.x : p.x - size.w / 2;
  const y = screen ? p.y : p.y - size.h / 2;
  const node = ops.makeNode(kind, { x, y }, defaultTitle(kind, a.c.doc));
  store().commit(a.wsId, ops.addNode(a.c.doc, node));
  store().setSelection(a.wsId, [node.id]);
}

export function defaultTitle(kind: NodeKind, doc: { nodes: Record<string, { kind: NodeKind }> }): string {
  const base = i18n.t(`canvas.kinds.${kind}`);
  const count = Object.values(doc.nodes).filter((n) => n.kind === kind).length;
  return count === 0 ? base : `${base} ${count + 1}`;
}
