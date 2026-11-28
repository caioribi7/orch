/** Ações de squads chamadas por atalhos, menus, pelo corpo da squad e pela ponte (CLI). */
import { create } from "zustand";
import i18n from "@/core/i18n";
import type { Id } from "@/core/model";
import { toast } from "@/design/ui/Toast";
import { useApp } from "@/state/appStore";
import { useCanvas } from "@/state/canvasStore";
import { focusTerminal } from "@/terminals/sessions";
import * as ops from "./ops";
import * as sq from "./squads";
import type { Point } from "./camera";

const store = () => useCanvas.getState();

function active() {
  const wsId = useApp.getState().activeWorkspaceId;
  const c = wsId ? store().canvases[wsId] : undefined;
  return wsId && c ? { wsId, c } : null;
}

export function nextSquadTitle(wsId: Id): string {
  const doc = store().canvases[wsId]?.doc;
  const count = doc ? Object.values(doc.nodes).filter((n) => n.kind === "squad").length : 0;
  return `${i18n.t("canvas.kinds.squad")} ${count + 1}`;
}

/** Cria uma squad com os terminais (2+). Devolve o id ou null. */
export function createSquad(wsId: Id, ids: Id[], title?: string): Id | null {
  const c = store().canvases[wsId];
  if (!c) return null;
  const r = sq.makeSquad(c.doc, ids, title?.trim() || nextSquadTitle(wsId));
  if (!r.id) return null;
  store().commit(wsId, r.doc);
  return r.id;
}

/** Selecionar 2+ terminais → "Criar Squad". */
export function squadSelection() {
  const a = active();
  if (!a) return;
  const terms = a.c.selection.filter((id) => a.c.doc.nodes[id]?.kind === "terminal");
  if (terms.length < 2) return toast(i18n.t("squad.needTwo"));
  const id = createSquad(a.wsId, terms);
  if (id) store().setSelection(a.wsId, [id]);
}

/** Membro visível na squad (não entra no desfazer). */
export function setSquadActive(wsId: Id, squadId: Id, member: Id, focus = false) {
  const c = store().canvases[wsId];
  const s = c?.doc.nodes[squadId];
  if (!c || !s?.squad?.members.includes(member)) return;
  if (s.squad.active !== member) store().setDoc(wsId, ops.updateNodes(c.doc, [squadId], (n) => ({ ...n, squad: { ...n.squad!, active: member } })));
  if (focus) requestAnimationFrame(() => focusTerminal(member));
}

export function moveSquadMember(wsId: Id, squadId: Id, member: Id, index: number) {
  const c = store().canvases[wsId];
  if (c) store().commit(wsId, sq.reorderMember(c.doc, squadId, member, index));
}

/** Arrastar o membro para fora: ele volta ao canvas onde foi solto. */
export function releaseSquadMember(wsId: Id, squadId: Id, member: Id, at: Point) {
  const c = store().canvases[wsId];
  if (!c) return;
  store().commit(wsId, sq.removeFromSquad(c.doc, squadId, member, at));
  store().setSelection(wsId, [member]);
}

export function addSquadMembers(wsId: Id, squadId: Id, ids: Id[]) {
  const c = store().canvases[wsId];
  if (c) store().commit(wsId, sq.addToSquad(c.doc, squadId, ids));
}

export function dissolve(wsId: Id, squadId: Id) {
  const c = store().canvases[wsId];
  if (c) store().commit(wsId, sq.dissolveSquad(c.doc, squadId));
}

export function setListWidth(wsId: Id, squadId: Id, w: number, commit: boolean) {
  const c = store().canvases[wsId];
  if (!c) return;
  const next = ops.updateNodes(c.doc, [squadId], (n) => ({ ...n, squad: { members: [], ...n.squad, listWidth: Math.round(w) } }));
  if (commit) store().commit(wsId, next);
  else store().setDoc(wsId, next);
}

// ---------- atividade (lista lateral: última mensagem e horário) ----------

export const useActivity = create<{ last: Record<Id, { text: string; at: number }> }>()(() => ({ last: {} }));

/** Registra a última mensagem trocada por um terminal (chamado pela ponte). */
export function noteActivity(ids: Id[], text: string) {
  const at = Date.now();
  const short = text.replace(/\s+/g, " ").trim().slice(0, 120);
  useActivity.setState((s) => ({ last: { ...s.last, ...Object.fromEntries(ids.map((id) => [id, { text: short, at }])) } }));
}
