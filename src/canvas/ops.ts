/**
 * Operações puras sobre o documento do canvas.
 * Cada função recebe um CanvasDoc e devolve um NOVO CanvasDoc (nunca altera o original),
 * o que permite o desfazer por snapshots (ver core/history.ts).
 */
import {
  type CanvasDoc,
  type CanvasNode,
  type Id,
  type NodeKind,
  DEFAULT_NODE_SIZE,
  GRID,
  MIN_NODE_SIZE,
  newId,
} from "@/core/model";
import type { Rect } from "./camera";
import { snapToGrid } from "./snap";

export function addNode(doc: CanvasDoc, node: CanvasNode): CanvasDoc {
  return { nodes: { ...doc.nodes, [node.id]: node }, order: [...doc.order, node.id] };
}

export function makeNode(kind: NodeKind, rect: Partial<Rect> & { x: number; y: number }, title: string): CanvasNode {
  const size = DEFAULT_NODE_SIZE[kind];
  return {
    id: newId(),
    kind,
    x: snapToGrid(rect.x),
    y: snapToGrid(rect.y),
    w: Math.max(MIN_NODE_SIZE.w, snapToGrid(rect.w ?? size.w)),
    h: Math.max(MIN_NODE_SIZE.h, snapToGrid(rect.h ?? size.h)),
    title,
  };
}

export function updateNodes(doc: CanvasDoc, ids: Iterable<Id>, fn: (n: CanvasNode) => CanvasNode): CanvasDoc {
  const nodes = { ...doc.nodes };
  let changed = false;
  for (const id of ids) {
    const n = nodes[id];
    if (!n) continue;
    const next = fn(n);
    if (next !== n) {
      nodes[id] = next;
      changed = true;
    }
  }
  return changed ? { ...doc, nodes } : doc;
}

/** Move a partir das posições originais (`origin`) — evita acumular erro durante o arraste. */
export function moveFrom(doc: CanvasDoc, origin: CanvasDoc, ids: Id[], dx: number, dy: number, grid: boolean): CanvasDoc {
  return updateNodes(doc, ids, (n) => {
    const o = origin.nodes[n.id];
    if (!o || n.locked) return n;
    const x = grid ? snapToGrid(o.x + dx) : o.x + dx;
    const y = grid ? snapToGrid(o.y + dy) : o.y + dy;
    return x === n.x && y === n.y ? n : { ...n, x, y };
  });
}

export function nudge(doc: CanvasDoc, ids: Id[], dx: number, dy: number): CanvasDoc {
  return updateNodes(doc, ids, (n) => (n.locked ? n : { ...n, x: n.x + dx, y: n.y + dy }));
}

export type Handle = "n" | "s" | "e" | "w" | "ne" | "nw" | "se" | "sw";

/** Redimensiona a partir do retângulo original arrastando a alça `handle` por (dx, dy). */
export function resizeRect(o: Rect, handle: Handle, dx: number, dy: number, grid = true): Rect {
  let { x, y, w, h } = o;
  const s = (v: number) => (grid ? snapToGrid(v) : v);
  if (handle.includes("e")) w = s(o.x + o.w + dx) - x;
  if (handle.includes("s")) h = s(o.y + o.h + dy) - y;
  if (handle.includes("w")) {
    const right = o.x + o.w;
    x = Math.min(s(o.x + dx), right - MIN_NODE_SIZE.w);
    w = right - x;
  }
  if (handle.includes("n")) {
    const bottom = o.y + o.h;
    y = Math.min(s(o.y + dy), bottom - MIN_NODE_SIZE.h);
    h = bottom - y;
  }
  return { x, y, w: Math.max(MIN_NODE_SIZE.w, w), h: Math.max(MIN_NODE_SIZE.h, h) };
}

export function removeNodes(doc: CanvasDoc, ids: Iterable<Id>): CanvasDoc {
  const kill = new Set(ids);
  if (kill.size === 0) return doc;
  const nodes = { ...doc.nodes };
  for (const id of kill) delete nodes[id];
  return { nodes, order: doc.order.filter((id) => !kill.has(id)) };
}

/** Duplica e devolve o novo doc + ids das cópias (na mesma ordem). */
export function duplicate(doc: CanvasDoc, ids: Id[], offset = GRID * 2): { doc: CanvasDoc; ids: Id[] } {
  let next = doc;
  const created: Id[] = [];
  const ordered = doc.order.filter((id) => ids.includes(id)); // preserva empilhamento
  for (const id of ordered) {
    const n = doc.nodes[id];
    if (!n) continue;
    const copy: CanvasNode = { ...n, id: newId(), x: n.x + offset, y: n.y + offset };
    next = addNode(next, copy);
    created.push(copy.id);
  }
  return { doc: next, ids: created };
}

export function bringToFront(doc: CanvasDoc, ids: Id[]): CanvasDoc {
  const set = new Set(ids);
  const rest = doc.order.filter((id) => !set.has(id));
  const moved = doc.order.filter((id) => set.has(id));
  return { ...doc, order: [...rest, ...moved] };
}

export function sendToBack(doc: CanvasDoc, ids: Id[]): CanvasDoc {
  const set = new Set(ids);
  const rest = doc.order.filter((id) => !set.has(id));
  const moved = doc.order.filter((id) => set.has(id));
  return { ...doc, order: [...moved, ...rest] };
}

export function nodeRect(n: CanvasNode): Rect {
  return { x: n.x, y: n.y, w: n.w, h: n.h };
}
