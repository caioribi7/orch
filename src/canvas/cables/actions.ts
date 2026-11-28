/** Ações de cabos chamadas por atalhos, menus e pela ponte (CLI). */
import { create } from "zustand";
import i18n from "@/core/i18n";
import type { CanvasNode, Id } from "@/core/model";
import { toast } from "@/design/ui/Toast";
import { useApp } from "@/state/appStore";
import { useCanvas } from "@/state/canvasStore";
import { spotNear } from "../placement";
import { squadOf } from "../squads";
import * as ops from "../ops";
import { applyDefaults } from "../defaults";
import { defaultTitle, focusNode } from "../controller";
import { connect, disconnect, neighbors } from "./edges";
import { installSkillsFor } from "@/bridge/skill";

function active() {
  const wsId = useApp.getState().activeWorkspaceId;
  const c = wsId ? useCanvas.getState().canvases[wsId] : undefined;
  return wsId && c ? { wsId, c } : null;
}

/** Liga `from` a `targets` (com desfazer). Ligar um terminal instala a skill do ORCH. */
export function connectNodes(wsId: Id, from: Id, targets: Id[]): Id[] {
  const c = useCanvas.getState().canvases[wsId];
  if (!c) return [];
  const r = connect(c.doc, from, targets);
  if (!r.ids.length) return [];
  useCanvas.getState().commit(wsId, r.doc);
  const kinds = [from, ...targets].map((id) => c.doc.nodes[id]?.kind);
  if (kinds.includes("terminal")) void installSkillsFor();
  return r.ids;
}

/**
 * Ctrl+L: com 2+ nós selecionados liga o primeiro aos outros; com 0–1 liga a ferramenta
 * Conectar (arrastar de um nó até outro).
 */
export function connectSelection() {
  const a = active();
  if (!a) return;
  const sel = a.c.selection.filter((id) => a.c.doc.order.includes(id) && a.c.doc.nodes[id]?.kind !== "group");
  if (sel.length < 2) {
    useCanvas.getState().setTool("connect");
    return;
  }
  const made = connectNodes(a.wsId, sel[0]!, sel.slice(1));
  if (!made.length) toast(i18n.t("cables.already"));
}

export function disconnectEdges(wsId: Id, ids: Id[]) {
  const c = useCanvas.getState().canvases[wsId];
  if (c) useCanvas.getState().commit(wsId, disconnect(c.doc, ids));
}

// ---------- pular pelo cabo ----------

/** Caminho percorrido com Ctrl+Alt+→ (para ← voltar pelo mesmo caminho). */
const trail: Id[] = [];

/**
 * Ctrl+Alt+→ vai para o próximo nó ligado (preferindo os à direita e sem voltar de onde veio);
 * Ctrl+Alt+← volta pelo caminho (ou, sem caminho, vai para o ligado mais à esquerda).
 */
export function jumpLinked(dir: 1 | -1) {
  const a = active();
  const cur = a?.c.selection[0];
  if (!a || !cur) return;
  const doc = a.c.doc;
  const near = neighbors(doc, cur).filter((id) => doc.order.includes(id));
  if (!near.length) return toast(i18n.t("cables.noLinks"));
  const cx = (id: Id) => {
    const n = doc.nodes[id]!;
    return n.x + n.w / 2;
  };
  let next: Id | undefined;
  if (dir === -1 && trail.length && trail[trail.length - 1] !== cur && near.includes(trail[trail.length - 1]!)) {
    next = trail.pop();
  } else {
    const came = trail[trail.length - 1];
    const sorted = [...near].sort((p, q) => dir * (cx(p) - cx(q)));
    const ahead = sorted.filter((id) => (dir === 1 ? cx(id) >= cx(cur) : cx(id) <= cx(cur)) && id !== came);
    next = ahead[0] ?? sorted.find((id) => id !== came) ?? sorted[0];
    if (dir === 1) trail.push(cur);
    else trail.length = 0;
  }
  if (!next) return;
  if (trail.length > 50) trail.splice(0, trail.length - 50);
  useCanvas.getState().setSelection(a.wsId, [next]);
  focusNode(next);
}

// ---------- posição livre e encadear notas ----------

/** Cria um nó do tipo `kind` ao lado de `from`, em espaço livre, ligado por cabo. */
export function addLinkedNode(wsId: Id, from: Id, kind: CanvasNode["kind"], title?: string): CanvasNode | null {
  const c = useCanvas.getState().canvases[wsId];
  const src = c?.doc.nodes[from];
  if (!c || !src) return null;
  const base = applyDefaults(ops.makeNode(kind, { x: 0, y: 0 }, title || defaultTitle(kind, c.doc)));
  // Membro de squad: o lugar livre é procurado em volta da squad (ele está escondido dentro dela).
  const spot = spotNear(c.doc, ops.nodeRect(squadOf(c.doc, from) ?? src), base);
  const node: CanvasNode = { ...base, x: spot.x, y: spot.y };
  const added = ops.addNode(c.doc, node);
  const r = connect(added, from, [node.id]);
  useCanvas.getState().commit(wsId, r.doc);
  return node;
}

/** Mapa mental: nova nota encadeada à nota selecionada (Ctrl+Alt+N). */
export function chainNote() {
  const a = active();
  const id = a?.c.selection.length === 1 ? a.c.selection[0] : undefined;
  const src = id ? a!.c.doc.nodes[id] : undefined;
  if (!a || !src || (src.kind !== "note" && src.kind !== "text")) return toast(i18n.t("cables.chainHint"));
  const node = addLinkedNode(a.wsId, src.id, src.kind);
  if (!node) return;
  if (node.kind === "text") {
    const c = useCanvas.getState().canvases[a.wsId]!;
    useCanvas.getState().setDoc(a.wsId, ops.updateNodes(c.doc, [node.id], (n) => ({ ...n, text: { content: "", size: src.text?.size ?? 20 } })));
  }
  useCanvas.getState().setSelection(a.wsId, [node.id]);
  focusNode(node.id);
}

// ---------- popover de conexões ----------

export const useConnPopover = create<{ open: { wsId: Id; id: Id; x: number; y: number } | null }>()(() => ({ open: null }));

export function openConnections(wsId: Id, id: Id, x: number, y: number) {
  useConnPopover.setState({ open: { wsId, id, x, y } });
}
