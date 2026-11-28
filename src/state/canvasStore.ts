/**
 * Estado dos canvases, um por workspace.
 *
 * - `doc`: nós e ordem (entra no desfazer)
 * - `camera`: posição/zoom (não entra no desfazer)
 * - `selection`: ids selecionados (não entra no desfazer)
 *
 * Mudanças:
 * - `setDoc`: atualização "ao vivo" durante um gesto (sem histórico)
 * - `commit`: fecha uma ação e registra o snapshot de antes no histórico
 */
import { create } from "zustand";
import type { Camera, CanvasDoc, Id, NodeKind } from "@/core/model";
import { type History, emptyHistory, record, redo, undo } from "@/core/history";
import { emptyCanvas } from "@/core/migrations";
import { normalizeDoc } from "@/canvas/organize";

export type Tool = "select" | "hand" | "connect" | Exclude<NodeKind, "group" | "file" | "binder" | "squad">;

export interface WsCanvas {
  doc: CanvasDoc;
  camera: Camera;
  selection: Id[];
  history: History<CanvasDoc>;
}

interface CanvasState {
  canvases: Record<Id, WsCanvas>;
  tool: Tool;
  setTool(tool: Tool): void;

  init(wsId: Id, doc: CanvasDoc, camera: Camera): void;
  drop(wsId: Id): void;
  setDoc(wsId: Id, doc: CanvasDoc): void;
  commit(wsId: Id, next: CanvasDoc, before?: CanvasDoc): void;
  undo(wsId: Id): void;
  redo(wsId: Id): void;
  setCamera(wsId: Id, camera: Camera): void;
  setSelection(wsId: Id, ids: Id[]): void;
}

const blank = (): WsCanvas => {
  const c = emptyCanvas();
  return { doc: c.doc, camera: c.camera, selection: [], history: emptyHistory() };
};

export const useCanvas = create<CanvasState>()((set) => {
  const patch = (wsId: Id, fn: (c: WsCanvas) => Partial<WsCanvas> | null) =>
    set((s) => {
      const cur = s.canvases[wsId] ?? blank();
      const p = fn(cur);
      if (!p) return {};
      return { canvases: { ...s.canvases, [wsId]: { ...cur, ...p } } };
    });

  return {
    canvases: {},
    tool: "select",
    setTool: (tool) => set({ tool }),

    init(wsId, doc, camera) {
      set((s) => ({ canvases: { ...s.canvases, [wsId]: { doc: normalizeDoc(doc), camera, selection: [], history: emptyHistory() } } }));
    },

    drop(wsId) {
      set((s) => {
        const canvases = { ...s.canvases };
        delete canvases[wsId];
        return { canvases };
      });
    },

    setDoc: (wsId, raw) =>
      patch(wsId, (c) => {
        const doc = normalizeDoc(raw);
        return c.doc === doc ? null : { doc };
      }),

    commit: (wsId, raw, before) =>
      patch(wsId, (c) => {
        const next = normalizeDoc(raw);
        const prev = before ?? c.doc;
        if (prev === next) return c.doc === next ? null : { doc: next };
        const selection = c.selection.filter((id) => id in next.nodes);
        return { doc: next, history: record(c.history, prev), selection };
      }),

    undo: (wsId) =>
      patch(wsId, (c) => {
        const r = undo(c.history, c.doc);
        if (!r) return null;
        return { doc: r.value, history: r.history, selection: c.selection.filter((id) => id in r.value.nodes) };
      }),

    redo: (wsId) =>
      patch(wsId, (c) => {
        const r = redo(c.history, c.doc);
        if (!r) return null;
        return { doc: r.value, history: r.history, selection: c.selection.filter((id) => id in r.value.nodes) };
      }),

    setCamera: (wsId, camera) => patch(wsId, () => ({ camera })),

    setSelection: (wsId, ids) =>
      patch(wsId, (c) => {
        if (ids.length === c.selection.length && ids.every((id, i) => c.selection[i] === id)) return null;
        return { selection: ids };
      }),
  };
});
