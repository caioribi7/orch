/**
 * Cabos (funções puras, testadas em cables.test.ts).
 *
 * Regras:
 * - cabo liga dois nós diferentes; no máximo um cabo por par;
 * - ponta numa nota que virou página de binder passa para o binder (o binder dá acesso às páginas);
 * - ponta num terminal que entrou numa squad passa para a squad (ligar a squad liga todos);
 * - ponta num nó que sumiu → o cabo sai; cable tie com menos de 2 cabos some.
 * `normalizeEdges` devolve o MESMO doc se nada mudou.
 */
import type { CableTie, CanvasDoc, Edge, Id } from "@/core/model";
import { newId } from "@/core/model";

const pairKey = (a: Id, b: Id) => (a < b ? `${a}|${b}` : `${b}|${a}`);

export function normalizeEdges(doc: CanvasDoc): CanvasDoc {
  const edges = doc.edges;
  const ties = doc.ties;
  if (!edges && !ties) return doc;
  const visible = new Set(doc.order);
  const owner = new Map<Id, Id>();
  for (const id of doc.order) {
    for (const p of doc.nodes[id]?.binder?.pages ?? []) owner.set(p, id);
    for (const m of doc.nodes[id]?.squad?.members ?? []) owner.set(m, id);
  }
  const resolve = (id: Id) => (visible.has(id) ? id : owner.get(id));

  let changed = false;
  const nextEdges: Record<Id, Edge> = {};
  const seen = new Set<string>();
  for (const e of Object.values(edges ?? {})) {
    const a = resolve(e.a);
    const b = resolve(e.b);
    if (!a || !b || a === b || seen.has(pairKey(a, b))) {
      changed = true;
      continue;
    }
    seen.add(pairKey(a, b));
    if (a !== e.a || b !== e.b) {
      changed = true;
      nextEdges[e.id] = { ...e, a, b };
    } else nextEdges[e.id] = e;
  }

  const nextTies: Record<Id, CableTie> = {};
  for (const t of Object.values(ties ?? {})) {
    const list = t.edges.filter((id) => nextEdges[id]);
    if (list.length < 2) {
      changed = true;
      continue;
    }
    if (list.length !== t.edges.length) {
      changed = true;
      nextTies[t.id] = { ...t, edges: list };
    } else nextTies[t.id] = t;
  }
  if (!changed) return doc;
  return { ...doc, edges: nextEdges, ties: nextTies };
}

export const edgeList = (doc: CanvasDoc): Edge[] => Object.values(doc.edges ?? {});

export function edgeBetween(doc: CanvasDoc, a: Id, b: Id): Edge | undefined {
  return edgeList(doc).find((e) => (e.a === a && e.b === b) || (e.a === b && e.b === a));
}

/** Liga `a` a cada um de `targets`. Pares já ligados ficam como estão. */
export function connect(doc: CanvasDoc, a: Id, targets: Id[]): { doc: CanvasDoc; ids: Id[] } {
  const edges = { ...(doc.edges ?? {}) };
  const ids: Id[] = [];
  for (const b of targets) {
    if (b === a || !doc.nodes[a] || !doc.nodes[b] || edgeBetween({ ...doc, edges }, a, b)) continue;
    const e: Edge = { id: newId(), a, b };
    edges[e.id] = e;
    ids.push(e.id);
  }
  if (!ids.length) return { doc, ids };
  return { doc: normalizeEdges({ ...doc, edges }), ids };
}

export function disconnect(doc: CanvasDoc, edgeIds: Id[]): CanvasDoc {
  if (!edgeIds.some((id) => doc.edges?.[id])) return doc;
  const edges = { ...(doc.edges ?? {}) };
  for (const id of edgeIds) delete edges[id];
  return normalizeEdges({ ...doc, edges });
}

/** Nós ligados a `id` (a outra ponta de cada cabo), na ordem dos cabos. */
export function neighbors(doc: CanvasDoc, id: Id): Id[] {
  return edgeList(doc).flatMap((e) => (e.a === id ? [e.b] : e.b === id ? [e.a] : []));
}

export function edgesOf(doc: CanvasDoc, id: Id): Edge[] {
  return edgeList(doc).filter((e) => e.a === id || e.b === id);
}

/** Cabos entre nós da lista (para copiar/duplicar levando as ligações internas). */
export function edgesWithin(doc: CanvasDoc, ids: Id[]): Edge[] {
  const set = new Set(ids);
  return edgeList(doc).filter((e) => set.has(e.a) && set.has(e.b));
}

/** Copia cabos trocando os ids das pontas pelo `map` (colar). */
export function remapEdges(doc: CanvasDoc, list: Edge[], map: Map<Id, Id>): CanvasDoc {
  if (!list.length) return doc;
  const edges = { ...(doc.edges ?? {}) };
  for (const e of list) {
    const a = map.get(e.a);
    const b = map.get(e.b);
    if (!a || !b) continue;
    const id = newId();
    edges[id] = { id, a, b };
  }
  return normalizeEdges({ ...doc, edges });
}

/** Cria um cable tie em `at` amarrando os cabos (tira-os de outros ties). */
export function tieEdges(doc: CanvasDoc, edgeIds: Id[], at: { x: number; y: number }): CanvasDoc {
  const list = edgeIds.filter((id) => doc.edges?.[id]);
  if (list.length < 2) return doc;
  const ties: Record<Id, CableTie> = {};
  for (const t of Object.values(doc.ties ?? {})) ties[t.id] = { ...t, edges: t.edges.filter((e) => !list.includes(e)) };
  const id = newId();
  ties[id] = { id, x: at.x, y: at.y, edges: list };
  return normalizeEdges({ ...doc, ties });
}

export function removeTie(doc: CanvasDoc, tieId: Id): CanvasDoc {
  if (!doc.ties?.[tieId]) return doc;
  const ties = { ...doc.ties };
  delete ties[tieId];
  return { ...doc, ties };
}

export function moveTie(doc: CanvasDoc, tieId: Id, x: number, y: number): CanvasDoc {
  const t = doc.ties?.[tieId];
  if (!t) return doc;
  return { ...doc, ties: { ...doc.ties, [tieId]: { ...t, x, y } } };
}
