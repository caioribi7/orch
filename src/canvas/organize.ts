/**
 * Organização do canvas (funções puras, testadas em canvas.test.ts):
 * grupos, alinhar, distribuir, Tidy e copiar/colar.
 */
import { type CanvasDoc, type CanvasNode, type Edge, GRID, type Id, newId } from "@/core/model";
import { type Point, type Rect, boundsOf } from "./camera";
import { snapToGrid } from "./snap";
import { edgesWithin, normalizeEdges, remapEdges } from "./cables/edges";
import { normalizeSquads, squadMembers } from "./squads";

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
  const visible = new Set(doc.order);
  for (const id of doc.order) {
    const g = (nodes ?? doc.nodes)[id];
    if (!g || g.kind !== "group") continue;
    const members = (g.group?.members ?? []).filter((m) => {
      const n = doc.nodes[m];
      if (!n || isGroup(n) || taken.has(m) || !visible.has(m)) return false;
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
  return nodes ? { ...doc, nodes, order } : doc;
}

/** Inclui os membros de cada grupo da lista (para mover/duplicar/copiar o grupo inteiro). */
export function expandGroups(doc: CanvasDoc, ids: Id[]): Id[] {
  const out = new Set(ids);
  for (const id of ids) for (const m of doc.nodes[id]?.group?.members ?? []) out.add(m);
  return [...out];
}

/** Grupos + páginas de binders (para copiar/duplicar levando tudo junto). */
export function expandChildren(doc: CanvasDoc, ids: Id[]): Id[] {
  const out = new Set(expandGroups(doc, ids));
  for (const id of [...out]) {
    for (const p of doc.nodes[id]?.binder?.pages ?? []) out.add(p);
    for (const m of doc.nodes[id]?.squad?.members ?? []) out.add(m);
  }
  return [...out];
}

// ---------- binders ----------

/**
 * Regras do binder:
 * - página = nota que existe; uma nota só pode estar em um binder (o primeiro na ordem ganha);
 * - páginas ficam em `nodes` mas FORA de `order` (o canvas inteiro as ignora);
 * - nota escondida que nenhum binder referencia volta para o canvas (ex.: binder apagado);
 * - binder vazio continua existindo (vira coluna de kanban).
 * Devolve o MESMO doc se nada mudou.
 */
export function normalizeBinders(doc: CanvasDoc): CanvasDoc {
  let nodes: Record<Id, CanvasNode> | null = null;
  // Membros de squad também ficam fora de `order` (ver squads.ts).
  const owned = squadMembers(doc);
  for (const id of doc.order) {
    const b = doc.nodes[id];
    if (!b || b.kind !== "binder") continue;
    const pages = (b.binder?.pages ?? []).filter((p) => {
      const n = doc.nodes[p];
      if (!n || n.kind !== "note" || owned.has(p)) return false;
      owned.add(p);
      return true;
    });
    const cur = b.binder ?? { pages: [] };
    const active = cur.active && pages.includes(cur.active) ? cur.active : pages[0];
    if (pages.length === cur.pages.length && active === cur.active && b.binder) continue;
    nodes ??= { ...doc.nodes };
    nodes[id] = { ...b, binder: { ...cur, pages, active } };
  }
  const inOrder = new Set(doc.order);
  const hidden = doc.order.some((id) => owned.has(id));
  const orphans = Object.keys(doc.nodes).filter((id) => !inOrder.has(id) && !owned.has(id));
  if (!nodes && !hidden && !orphans.length) return doc;
  const order = hidden || orphans.length ? [...doc.order.filter((id) => !owned.has(id)), ...orphans] : doc.order;
  return { ...doc, nodes: nodes ?? doc.nodes, order };
}

/** Tudo que mantém o doc coerente (roda em todo setDoc/commit). */
export function normalizeDoc(doc: CanvasDoc): CanvasDoc {
  return normalizeEdges(normalizeGroups(normalizeBinders(normalizeSquads(doc))));
}

/** Binder em que a nota está (ou undefined). */
export function binderOf(doc: CanvasDoc, id: Id): CanvasNode | undefined {
  return Object.values(doc.nodes).find((n) => n.binder?.pages.includes(id));
}

/** Põe notas num binder (no fim, ou em `index`). A primeira vira a página ativa. */
export function addToBinder(doc: CanvasDoc, binderId: Id, noteIds: Id[], index?: number): CanvasDoc {
  const b = doc.nodes[binderId];
  if (!b || b.kind !== "binder") return doc;
  const notes = noteIds.filter((id) => doc.nodes[id]?.kind === "note" && id !== binderId);
  if (!notes.length) return doc;
  const nodes = { ...doc.nodes };
  // Tira de outros binders (regra: um binder por nota).
  for (const n of Object.values(doc.nodes)) {
    if (n.id !== binderId && n.binder?.pages.some((p) => notes.includes(p))) {
      nodes[n.id] = { ...n, binder: { ...n.binder, pages: n.binder.pages.filter((p) => !notes.includes(p)) } };
    }
  }
  const pages = (b.binder?.pages ?? []).filter((p) => !notes.includes(p));
  pages.splice(index ?? pages.length, 0, ...notes);
  nodes[binderId] = { ...b, binder: { ...b.binder, pages, active: notes[0] } };
  // A posição guardada da nota vira a do binder: se o binder sumir, ela reaparece ali.
  notes.forEach((id, i) => (nodes[id] = { ...nodes[id]!, x: b.x + i * GRID, y: b.y + i * GRID }));
  return normalizeDoc({ ...doc, nodes });
}

/** Tira uma página do binder e a devolve ao canvas em `at` (canto superior esquerdo). */
export function removeFromBinder(doc: CanvasDoc, binderId: Id, noteId: Id, at: Point): CanvasDoc {
  const b = doc.nodes[binderId];
  const n = doc.nodes[noteId];
  if (!b?.binder || !n || !b.binder.pages.includes(noteId)) return doc;
  const pages = b.binder.pages.filter((p) => p !== noteId);
  const nodes = {
    ...doc.nodes,
    [binderId]: { ...b, binder: { ...b.binder, pages, active: b.binder.active === noteId ? pages[0] : b.binder.active } },
    [noteId]: { ...n, x: snapToGrid(at.x), y: snapToGrid(at.y) },
  };
  return normalizeDoc({ nodes, order: [...doc.order.filter((id) => id !== noteId), noteId] });
}

/** Reordena as abas: move `noteId` para a posição `index`. */
export function reorderPage(doc: CanvasDoc, binderId: Id, noteId: Id, index: number): CanvasDoc {
  const b = doc.nodes[binderId];
  if (!b?.binder || !b.binder.pages.includes(noteId)) return doc;
  const pages = b.binder.pages.filter((p) => p !== noteId);
  pages.splice(Math.max(0, Math.min(index, pages.length)), 0, noteId);
  if (pages.every((p, i) => p === b.binder!.pages[i])) return doc;
  return { ...doc, nodes: { ...doc.nodes, [binderId]: { ...b, binder: { ...b.binder, pages } } } };
}

/** Cria um binder com as notas (precisa de 1+ nota), no lugar da primeira. */
export function makeBinder(doc: CanvasDoc, noteIds: Id[], title: string): { doc: CanvasDoc; id: Id | null } {
  const notes = noteIds.map((id) => doc.nodes[id]).filter((n): n is CanvasNode => n?.kind === "note");
  if (!notes.length) return { doc, id: null };
  const first = [...notes].sort((a, b) => a.y - b.y || a.x - b.x)[0]!;
  const id = newId();
  const binder: CanvasNode = {
    id,
    kind: "binder",
    x: first.x,
    y: first.y,
    w: Math.max(first.w, 380),
    h: Math.max(first.h, 380) + 36,
    title,
    binder: { pages: [] },
  };
  const next = { ...doc, nodes: { ...doc.nodes, [id]: binder }, order: [...doc.order, id] };
  return { doc: addToBinder(next, id, notes.map((n) => n.id)), id };
}

/** Binder debaixo de um ponto (o de cima vence), ignorando `skip`. */
export function binderAt(doc: CanvasDoc, p: Point, skip: Id[] = []): CanvasNode | undefined {
  for (let i = doc.order.length - 1; i >= 0; i--) {
    const n = doc.nodes[doc.order[i]!];
    if (n?.kind === "binder" && !skip.includes(n.id) && p.x >= n.x && p.x <= n.x + n.w && p.y >= n.y && p.y <= n.y + n.h) return n;
  }
  return undefined;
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
  return { doc: { ...doc, nodes, order: doc.order.filter((id) => !kill.has(id)) }, members };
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
  /** Cabos entre os nós copiados. */
  edges?: Edge[];
}

export function copyPayload(doc: CanvasDoc, ids: Id[]): ClipPayload {
  const all = expandChildren(doc, ids);
  const visible = doc.order.filter((id) => all.includes(id));
  const hidden = all.filter((id) => !doc.order.includes(id) && doc.nodes[id]);
  const nodes = [...visible, ...hidden].map((id) => doc.nodes[id]!);
  const edges = edgesWithin(doc, all);
  return { orch: "canvas-nodes", version: 1, nodes, ...(edges.length ? { edges } : {}) };
}

export function parsePayload(text: string): ClipPayload | null {
  try {
    const o = JSON.parse(text) as Partial<ClipPayload>;
    if (o?.orch !== "canvas-nodes" || !Array.isArray(o.nodes)) return null;
    const nodes = o.nodes.filter((n) => n && typeof n.id === "string" && typeof n.kind === "string" && Number.isFinite(n.x) && Number.isFinite(n.y));
    const edges = Array.isArray(o.edges) ? o.edges.filter((e) => e && typeof e.a === "string" && typeof e.b === "string") : [];
    return nodes.length ? { orch: "canvas-nodes", version: 1, nodes, edges } : null;
  } catch {
    return null;
  }
}

/**
 * Coloca cópias dos nós com o canto superior esquerdo em `at`. Ids novos; grupos apontam para
 * as cópias dos membros. Notas viram cópias (o texto vem de `seedText`/`copyFrom`).
 */
export function pasteNodes(doc: CanvasDoc, nodes: CanvasNode[], at: Point, edges: Edge[] = []): { doc: CanvasDoc; ids: Id[] } {
  if (!nodes.length) return { doc, ids: [] };
  const pageIds = new Set(nodes.flatMap((n) => [...(n.binder?.pages ?? []), ...(n.squad?.members ?? [])]));
  const plain = nodes.filter((n) => !isGroup(n) && !pageIds.has(n.id));
  const b = boundsOf((plain.length ? plain : nodes).map(rectOf))!;
  const dx = snapToGrid(at.x) - b.x;
  const dy = snapToGrid(at.y) - b.y;
  const map = new Map<Id, Id>(nodes.map((n) => [n.id, newId()]));
  const added: CanvasNode[] = nodes.map((n) => {
    const copy: CanvasNode = { ...n, id: map.get(n.id)!, x: n.x + dx, y: n.y + dy };
    if (n.group) copy.group = { members: n.group.members.map((m) => map.get(m)).filter((m): m is Id => !!m) };
    if (n.binder) {
      const pages = n.binder.pages.map((m) => map.get(m)).filter((m): m is Id => !!m);
      copy.binder = { ...n.binder, pages, active: n.binder.active ? map.get(n.binder.active) : pages[0] };
    }
    if (n.squad) {
      const members = n.squad.members.map((m) => map.get(m)).filter((m): m is Id => !!m);
      copy.squad = { ...n.squad, members, active: n.squad.active ? map.get(n.squad.active) : members[0] };
    }
    if (n.kind === "note") copy.note = copyNote(n);
    // Cópia de terminal não é recruta de ninguém nem herda a tarefa inicial.
    if (n.term) copy.term = { ...n.term, recruitedBy: undefined, task: undefined };
    return copy;
  });
  const next: CanvasDoc = {
    ...doc,
    nodes: { ...doc.nodes, ...Object.fromEntries(added.map((n) => [n.id, n])) },
    order: [...doc.order, ...added.map((n) => n.id)],
  };
  const done = normalizeDoc(remapEdges(next, edges, map));
  return { doc: done, ids: added.filter((n) => done.order.includes(n.id)).map((n) => n.id) };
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
  const pageIds = new Set(p.nodes.flatMap((n) => [...(n.binder?.pages ?? []), ...(n.squad?.members ?? [])]));
  const plain = p.nodes.filter((n) => !isGroup(n) && !pageIds.has(n.id));
  const b = boundsOf((plain.length ? plain : p.nodes).map(rectOf))!;
  // pasteNodes encaixa na grade; para deslocamento 0 (Alt+arrastar) usamos a posição exata.
  const r = pasteNodes(doc, p.nodes, { x: b.x + offset, y: b.y + offset }, p.edges);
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
