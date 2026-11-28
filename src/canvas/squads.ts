/**
 * Squads (funções puras, testadas em canvas.test.ts).
 *
 * Regras:
 * - membro = nó de terminal que existe; um terminal só pode estar numa squad (a primeira na ordem ganha);
 * - membros ficam em `nodes` mas FORA de `order` (como as páginas do binder);
 * - squad com 1 membro se dissolve: o membro volta ao canvas no lugar dela e herda os cabos;
 *   squad sem membros some;
 * - cabo num membro passa para a squad (ver cables/edges.ts).
 * `normalizeSquads` devolve o MESMO doc se nada mudou.
 */
import { type CanvasDoc, type CanvasNode, type Edge, GRID, type Id, newId } from "@/core/model";
import { normalizeEdges } from "./cables/edges";

export function normalizeSquads(doc: CanvasDoc): CanvasDoc {
  let nodes: Record<Id, CanvasNode> | null = null;
  let order = doc.order;
  let edges = doc.edges;
  const owned = new Set<Id>();
  for (const id of doc.order) {
    const s = doc.nodes[id];
    if (!s || s.kind !== "squad") continue;
    const cur = s.squad ?? { members: [] };
    const members = cur.members.filter((m) => {
      const n = doc.nodes[m];
      if (!n || n.kind !== "terminal" || owned.has(m)) return false;
      owned.add(m);
      return true;
    });
    if (members.length < 2) {
      nodes ??= { ...doc.nodes };
      delete nodes[id];
      order = order.filter((o) => o !== id);
      const last = members[0];
      if (last) {
        owned.delete(last);
        nodes[last] = { ...nodes[last]!, x: s.x, y: s.y };
        order = [...order.filter((o) => o !== last), last];
        // O membro que sobrou herda os cabos da squad.
        if (edges) {
          const out: Record<Id, Edge> = {};
          for (const e of Object.values(edges)) out[e.id] = e.a === id ? { ...e, a: last } : e.b === id ? { ...e, b: last } : e;
          edges = out;
        }
      }
      continue;
    }
    const active = cur.active && members.includes(cur.active) ? cur.active : members[0];
    if (members.length === cur.members.length && active === cur.active && s.squad) continue;
    nodes ??= { ...doc.nodes };
    nodes[id] = { ...s, squad: { ...cur, members, active } };
  }
  if (!nodes) return doc;
  return { ...doc, nodes, order, edges };
}

/** Terminais que estão dentro de alguma squad (escondidos do canvas). */
export function squadMembers(doc: CanvasDoc): Set<Id> {
  const out = new Set<Id>();
  for (const id of doc.order) for (const m of doc.nodes[id]?.squad?.members ?? []) out.add(m);
  return out;
}

/** Squad em que o terminal está (ou undefined). */
export function squadOf(doc: CanvasDoc, id: Id): CanvasNode | undefined {
  for (const sid of doc.order) {
    const s = doc.nodes[sid];
    if (s?.squad?.members.includes(id)) return s;
  }
  return undefined;
}

/** Põe terminais na squad (no fim, ou em `index`), tirando-os de outras squads. */
export function addToSquad(doc: CanvasDoc, squadId: Id, ids: Id[], index?: number): CanvasDoc {
  const s = doc.nodes[squadId];
  if (!s || s.kind !== "squad") return doc;
  const terms = ids.filter((id) => doc.nodes[id]?.kind === "terminal");
  if (!terms.length) return doc;
  const nodes = { ...doc.nodes };
  for (const n of Object.values(doc.nodes)) {
    if (n.id !== squadId && n.squad?.members.some((m) => terms.includes(m))) {
      nodes[n.id] = { ...n, squad: { ...n.squad, members: n.squad.members.filter((m) => !terms.includes(m)) } };
    }
  }
  const members = (s.squad?.members ?? []).filter((m) => !terms.includes(m));
  members.splice(index ?? members.length, 0, ...terms);
  nodes[squadId] = { ...s, squad: { ...s.squad, members, active: terms[0] } };
  // A posição guardada do membro vira a da squad: se ela sumir, ele reaparece ali.
  terms.forEach((id, i) => (nodes[id] = { ...nodes[id]!, x: s.x + i * GRID, y: s.y + i * GRID }));
  return normalizeEdges({ ...doc, nodes, order: doc.order.filter((o) => !terms.includes(o)) });
}

/** Cria uma squad com 2+ terminais, no lugar do primeiro (de cima para baixo). Lead vai para o topo. */
export function makeSquad(doc: CanvasDoc, ids: Id[], title: string): { doc: CanvasDoc; id: Id | null } {
  const terms = ids.map((id) => doc.nodes[id]).filter((n): n is CanvasNode => n?.kind === "terminal" && doc.order.includes(n.id));
  if (terms.length < 2) return { doc, id: null };
  const sorted = [...terms].sort((a, b) => Number(!!b.term?.lead) - Number(!!a.term?.lead) || a.y - b.y || a.x - b.x);
  const first = [...terms].sort((a, b) => a.y - b.y || a.x - b.x)[0]!;
  const id = newId();
  const squad: CanvasNode = {
    id,
    kind: "squad",
    x: first.x,
    y: first.y,
    w: Math.max(first.w + 220, 860),
    h: Math.max(first.h + 40, 500),
    title,
    squad: { members: [] },
  };
  const next = { ...doc, nodes: { ...doc.nodes, [id]: squad }, order: [...doc.order, id] };
  return { doc: addToSquad(next, id, sorted.map((n) => n.id)), id };
}

/** Tira um membro da squad e o devolve ao canvas em `at` (canto superior esquerdo). */
export function removeFromSquad(doc: CanvasDoc, squadId: Id, id: Id, at: { x: number; y: number }): CanvasDoc {
  const s = doc.nodes[squadId];
  const n = doc.nodes[id];
  if (!s?.squad || !n || !s.squad.members.includes(id)) return doc;
  const members = s.squad.members.filter((m) => m !== id);
  return {
    ...doc,
    nodes: {
      ...doc.nodes,
      [squadId]: { ...s, squad: { ...s.squad, members, active: s.squad.active === id ? members[0] : s.squad.active } },
      [id]: { ...n, x: Math.round(at.x / GRID) * GRID, y: Math.round(at.y / GRID) * GRID },
    },
    order: [...doc.order.filter((o) => o !== id), id],
  };
}

export function reorderMember(doc: CanvasDoc, squadId: Id, id: Id, index: number): CanvasDoc {
  const s = doc.nodes[squadId];
  if (!s?.squad || !s.squad.members.includes(id)) return doc;
  const members = s.squad.members.filter((m) => m !== id);
  members.splice(Math.max(0, Math.min(index, members.length)), 0, id);
  if (members.every((m, i) => m === s.squad!.members[i])) return doc;
  return { ...doc, nodes: { ...doc.nodes, [squadId]: { ...s, squad: { ...s.squad, members } } } };
}

/**
 * Dissolve: os membros voltam ao canvas lado a lado, a partir da posição da squad, e cada um
 * herda os cabos que a squad tinha.
 */
export function dissolveSquad(doc: CanvasDoc, squadId: Id): CanvasDoc {
  const s = doc.nodes[squadId];
  if (!s?.squad) return doc;
  const nodes = { ...doc.nodes };
  delete nodes[squadId];
  let x = s.x;
  const members = s.squad.members.filter((m) => nodes[m]);
  for (const m of members) {
    nodes[m] = { ...nodes[m]!, x, y: s.y };
    x += nodes[m]!.w + GRID * 2;
  }
  const edges: Record<Id, Edge> = {};
  for (const e of Object.values(doc.edges ?? {})) {
    if (e.a !== squadId && e.b !== squadId) {
      edges[e.id] = e;
      continue;
    }
    const other = e.a === squadId ? e.b : e.a;
    for (const m of members) {
      const id = members.length === 1 ? e.id : newId();
      edges[id] = { id, a: m, b: other };
    }
  }
  return { ...doc, nodes, edges, order: [...doc.order.filter((o) => o !== squadId && !members.includes(o)), ...members] };
}

/** Squad debaixo de um ponto (a de cima vence), ignorando `skip`. */
export function squadAt(doc: CanvasDoc, p: { x: number; y: number }, skip: Id[] = []): CanvasNode | undefined {
  for (let i = doc.order.length - 1; i >= 0; i--) {
    const n = doc.nodes[doc.order[i]!];
    if (n?.kind === "squad" && !skip.includes(n.id) && p.x >= n.x && p.x <= n.x + n.w && p.y >= n.y && p.y <= n.y + n.h) return n;
  }
  return undefined;
}
