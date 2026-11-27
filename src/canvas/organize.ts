/**
 * Organização do canvas (funções puras, testadas em canvas.test.ts):
 * grupos, alinhar, distribuir, Tidy e copiar/colar.
 */
import { type CanvasDoc, type CanvasNode, GRID, type Id, newId } from "@/core/model";
import { type Point, type Rect, boundsOf } from "./camera";
import { snapToGrid } from "./snap";

export const GROUP_PAD = 24;

const rectOf = (n: CanvasNode): Rect => ({ x: n.x, y: n.y, w: n.w, h: n.h });
const isGroup = (n: CanvasNode | undefined) => n?.kind === "group";

// ---------- grupos ----------

/**
 * Mantém os grupos coerentes depois de qualquer mudança:
 * - membros que não existem mais saem; um nó só pode estar em um grupo;
 * - grupo com 0 ou 1 membro se dissolve;
 * - a moldura se ajusta em volta dos membros.
 * Devolve o MESMO doc se nada mudou (importante para o desfazer e para o React).
 */
export function normalizeGroups(doc: CanvasDoc): CanvasDoc {
  let nodes: Record<Id, CanvasNode> | null = null;
  let order = doc.order;
  const taken = new Set<Id>();
  for (const id of doc.order) {
    const g = (nodes ?? doc.nodes)[id];
    if (!g || g.kind !== "group") continue;
    const members = (g.group?.members ?? []).filter((m) => {
      const n = doc.nodes[m];
      if (!n || isGroup(n) || taken.has(m)) return false;
      taken.add(m);
      return true;
    });
    if (members.length < 2) {
      nodes ??= { ...doc.nodes };
      delete nodes[id];
      order = order.filter((x) => x !== id);
      continue;
    }
    const b = boundsOf(members.map((m) => rectOf(doc.nodes[m]!)))!;
    const r = { x: b.x - GROUP_PAD, y: b.y - GROUP_PAD, w: b.w + GROUP_PAD * 2, h: b.h + GROUP_PAD * 2 };
    const sameMembers = members.length === g.group?.members.length;
    if (sameMembers && r.x === g.x && r.y === g.y && r.w === g.w && r.h === g.h) continue;
    nodes ??= { ...doc.nodes };
    nodes[id] = { ...g, ...r, group: { members } };
  }
  return nodes ? { nodes, order } : doc;
}

/** Inclui os membros de cada grupo da lista (para mover/duplicar/copiar o grupo inteiro). */
export function expandGroups(doc: CanvasDoc, ids: Id[]): Id[] {
  const out = new Set(ids);
  for (const id of ids) for (const m of doc.nodes[id]?.group?.members ?? []) out.add(m);
  return [...out];
}

/** Grupo de quem é este nó (ou undefined). */
export function groupOf(doc: CanvasDoc, id: Id): CanvasNode | undefined {
  return Object.values(doc.nodes).find((n) => n.group?.members.includes(id));
}

/** Cria um grupo com os nós (tira-os de outros grupos). Precisa de 2+ nós. */
export function makeGroup(doc: CanvasDoc, ids: Id[], title: string, color?: string): { doc: CanvasDoc; id: Id | null } {
  const members = ids.filter((id) => doc.nodes[id] && !isGroup(doc.nodes[id]));
  if (members.length < 2) return { doc, id: null };
  const nodes = { ...doc.nodes };
  for (const n of Object.values(doc.nodes)) {
    if (n.group && n.group.members.some((m) => members.includes(m))) {
      nodes[n.id] = { ...n, group: { members: n.group.members.filter((m) => !members.includes(m)) } };
    }
  }
  const id = newId();
  nodes[id] = { id, kind: "group", x: 0, y: 0, w: 0, h: 0, title, color, group: { members } };
  return { doc: normalizeGroups({ nodes, order: [id, ...doc.order] }), id };
}

/** Desfaz os grupos selecionados e os grupos que contêm algum nó selecionado. */
export function ungroup(doc: CanvasDoc, ids: Id[]): { doc: CanvasDoc; members: Id[] } {
  const kill = new Set<Id>();
  for (const id of ids) {
    if (isGroup(doc.nodes[id])) kill.add(id);
    const g = groupOf(doc, id);
    if (g) kill.add(g.id);
  }
  if (!kill.size) return { doc, members: [] };
  const nodes = { ...doc.nodes };
  const members: Id[] = [];
  for (const g of kill) {
    members.push(...(nodes[g]?.group?.members ?? []));
    delete nodes[g];
  }
  return { doc: { nodes, order: doc.order.filter((id) => !kill.has(id)) }, members };
}

// ---------- alinhar e distribuir ----------

export type Align = "left" | "centerX" | "right" | "top" | "middle" | "bottom";

const movable = (doc: CanvasDoc, ids: Id[]) => ids.map((id) => doc.nodes[id]).filter((n): n is CanvasNode => !!n && !isGroup(n));

function apply(doc: CanvasDoc, moves: Map<Id, Point>): CanvasDoc {
  let nodes: Record<Id, CanvasNode> | null = null;
  for (const [id, p] of moves) {
    const n = doc.nodes[id]!;
    if (n.locked || (n.x === p.x && n.y === p.y)) continue;
    nodes ??= { ...doc.nodes };
    nodes[id] = { ...n, x: p.x, y: p.y };
  }
  return nodes ? normalizeGroups({ ...doc, nodes }) : doc;
}

export function align(doc: CanvasDoc, ids: Id[], how: Align): CanvasDoc {
  const list = movable(doc, ids);
  if (list.length < 2) return doc;
  const b = boundsOf(list.map(rectOf))!;
  const moves = new Map<Id, Point>();
  for (const n of list) {
    let { x, y } = n;
    if (how === "left") x = b.x;
    if (how === "right") x = b.x + b.w - n.w;
    if (how === "centerX") x = Math.round(b.x + (b.w - n.w) / 2);
    if (how === "top") y = b.y;
    if (how === "bottom") y = b.y + b.h - n.h;
    if (how === "middle") y = Math.round(b.y + (b.h - n.h) / 2);
    moves.set(n.id, { x, y });
  }
  return apply(doc, moves);
}

/** Espaços iguais entre os nós (horizontal ou vertical). Precisa de 3+. */
export function distribute(doc: CanvasDoc, ids: Id[], axis: "x" | "y"): CanvasDoc {
  const list = movable(doc, ids);
  if (list.length < 3) return doc;
  const pos = (n: CanvasNode) => (axis === "x" ? n.x : n.y);
  const size = (n: CanvasNode) => (axis === "x" ? n.w : n.h);
  const sorted = [...list].sort((a, b) => pos(a) - pos(b));
  const first = sorted[0]!;
  const last = sorted[sorted.length - 1]!;
  const span = pos(last) + size(last) - pos(first);
  const total = sorted.reduce((s, n) => s + size(n), 0);
  const gap = (span - total) / (sorted.length - 1);
  const moves = new Map<Id, Point>();
  let at = pos(first);
  for (const n of sorted) {
    const v = Math.round(at);
    moves.set(n.id, axis === "x" ? { x: v, y: n.y } : { x: n.x, y: v });
    at += size(n) + gap;
  }
  return apply(doc, moves);
}

// ---------- Tidy ----------

export type TidyLayout = "grid" | "row" | "column";
export const TIDY_ORDER: TidyLayout[] = ["grid", "row", "column"];
export const TIDY_GAP = GRID * 2;

/** Arruma os nós (em ordem de leitura) em grade, linha ou coluna, a partir do canto atual. */
export function tidy(doc: CanvasDoc, ids: Id[], layout: TidyLayout): CanvasDoc {
  const list = movable(doc, ids).sort((a, b) => a.y - b.y || a.x - b.x);
  if (list.length < 2) return doc;
  const b = boundsOf(list.map(rectOf))!;
  const x0 = snapToGrid(b.x);
  const y0 = snapToGrid(b.y);
  const cols = layout === "row" ? list.length : layout === "column" ? 1 : Math.ceil(Math.sqrt(list.length));
  const moves = new Map<Id, Point>();
  // Larguras por coluna e alturas por linha: nada se sobrepõe mesmo com tamanhos diferentes.
  const colW: number[] = [];
  const rowH: number[] = [];
  list.forEach((n, i) => {
    const c = i % cols;
    const r = Math.floor(i / cols);
    colW[c] = Math.max(colW[c] ?? 0, n.w);
    rowH[r] = Math.max(rowH[r] ?? 0, n.h);
  });
  list.forEach((n, i) => {
    const c = i % cols;
    const r = Math.floor(i / cols);
    const x = x0 + colW.slice(0, c).reduce((s, w) => s + w + TIDY_GAP, 0);
    const y = y0 + rowH.slice(0, r).reduce((s, h) => s + h + TIDY_GAP, 0);
    moves.set(n.id, { x: snapToGrid(x), y: snapToGrid(y) });
  });
  return apply(doc, moves);
}

// ---------- copiar e colar ----------

export interface ClipPayload {
  orch: "canvas-nodes";
  version: 1;
  nodes: CanvasNode[];
}

export function copyPayload(doc: CanvasDoc, ids: Id[]): ClipPayload {
  const all = expandGroups(doc, ids);
  const nodes = doc.order.filter((id) => all.includes(id)).map((id) => doc.nodes[id]!);
  return { orch: "canvas-nodes", version: 1, nodes };
}

export function parsePayload(text: string): ClipPayload | null {
  try {
    const o = JSON.parse(text) as Partial<ClipPayload>;
    if (o?.orch !== "canvas-nodes" || !Array.isArray(o.nodes)) return null;
    const nodes = o.nodes.filter((n) => n && typeof n.id === "string" && typeof n.kind === "string" && Number.isFinite(n.x) && Number.isFinite(n.y));
    return nodes.length ? { orch: "canvas-nodes", version: 1, nodes } : null;
  } catch {
    return null;
  }
}

/**
 * Coloca cópias dos nós com o canto superior esquerdo em `at`. Ids novos; grupos apontam para
 * as cópias dos membros. Notas viram cópias (o texto vem de `seedText`/`copyFrom`).
 */
export function pasteNodes(doc: CanvasDoc, nodes: CanvasNode[], at: Point): { doc: CanvasDoc; ids: Id[] } {
  if (!nodes.length) return { doc, ids: [] };
  const plain = nodes.filter((n) => !isGroup(n));
  const b = boundsOf((plain.length ? plain : nodes).map(rectOf))!;
  const dx = snapToGrid(at.x) - b.x;
  const dy = snapToGrid(at.y) - b.y;
  const map = new Map<Id, Id>(nodes.map((n) => [n.id, newId()]));
  const added: CanvasNode[] = nodes.map((n) => {
    const copy: CanvasNode = { ...n, id: map.get(n.id)!, x: n.x + dx, y: n.y + dy };
    if (n.group) copy.group = { members: n.group.members.map((m) => map.get(m)).filter((m): m is Id => !!m) };
    if (n.kind === "note") copy.note = copyNote(n);
    return copy;
  });
  const next: CanvasDoc = {
    nodes: { ...doc.nodes, ...Object.fromEntries(added.map((n) => [n.id, n])) },
    order: [...doc.order, ...added.map((n) => n.id)],
  };
  return { doc: normalizeGroups(next), ids: added.filter((n) => !isGroup(n) || next.nodes[n.id]).map((n) => n.id) };
}

/** Config de uma cópia de nota: arquivo próprio no ~/.orch, texto inicial da original. */
export function copyNote(n: CanvasNode): CanvasNode["note"] {
  const src = n.note ?? {};
  const out = { ...src, copyFrom: src.seedText != null ? undefined : (src.copyFrom ?? { id: n.id, path: src.path }) };
  delete out.path;
  if (out.copyFrom === undefined) delete out.copyFrom;
  return out;
}

/** Duplicar (menu, Ctrl+D, Alt+arrastar): igual a colar com deslocamento, preservando grupos. */
export function duplicateNodes(doc: CanvasDoc, ids: Id[], offset: number): { doc: CanvasDoc; ids: Id[] } {
  const p = copyPayload(doc, ids);
  if (!p.nodes.length) return { doc, ids: [] };
  const plain = p.nodes.filter((n) => !isGroup(n));
  const b = boundsOf((plain.length ? plain : p.nodes).map(rectOf))!;
  // pasteNodes encaixa na grade; para deslocamento 0 (Alt+arrastar) usamos a posição exata.
  const r = pasteNodes(doc, p.nodes, { x: b.x + offset, y: b.y + offset });
  if (offset === 0) {
    const fix = snapToGrid(b.x) - b.x;
    const fixY = snapToGrid(b.y) - b.y;
    if (fix || fixY) {
      const nodes = { ...r.doc.nodes };
      for (const id of r.ids) nodes[id] = { ...nodes[id]!, x: nodes[id]!.x - fix, y: nodes[id]!.y - fixY };
      return { doc: normalizeGroups({ ...r.doc, nodes }), ids: r.ids };
    }
  }
  return r;
}
