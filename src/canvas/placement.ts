/**
 * Onde colocar nós criados por agentes (funções puras, testadas em canvas.test.ts).
 *
 * - `spotNear`: o lugar livre mais perto de um nó, tentando à direita, embaixo, à esquerda e em
 *   cima, cada vez mais longe, até achar um que não cubra nada;
 * - `teamSlots`: grade do time do Lead (colunas à direita dele).
 */
import { type CanvasDoc, GRID, type Id } from "@/core/model";
import { type Rect, intersects } from "./camera";
import { nodeRect } from "./ops";

const GAP = GRID * 2;

function free(r: Rect, others: Rect[]): boolean {
  const padded = { x: r.x - GAP / 2, y: r.y - GAP / 2, w: r.w + GAP, h: r.h + GAP };
  return !others.some((o) => intersects(padded, o));
}

const snap = (v: number) => Math.round(v / GRID) * GRID;

/** `r` não cobre nenhum nó visível (com uma folga)? */
export function isFree(doc: CanvasDoc, r: Rect, skip: Id[] = []): boolean {
  return free(r, doc.order.filter((id) => !skip.includes(id) && doc.nodes[id]).map((id) => nodeRect(doc.nodes[id]!)));
}

export function spotNear(doc: CanvasDoc, src: Rect, size: { w: number; h: number }, skip: Id[] = []): Rect {
  const others = doc.order.filter((id) => !skip.includes(id) && doc.nodes[id]).map((id) => nodeRect(doc.nodes[id]!));
  const { w, h } = size;
  for (let k = 0; k < 24; k++) {
    const step = k * (GRID * 4);
    const candidates: Rect[] = [
      { x: src.x + src.w + GAP * 2, y: src.y + step, w, h },
      { x: src.x + step, y: src.y + src.h + GAP * 2, w, h },
      { x: src.x - w - GAP * 2, y: src.y + step, w, h },
      { x: src.x + step, y: src.y - h - GAP * 2, w, h },
      { x: src.x + src.w + GAP * 2, y: src.y - step, w, h },
    ];
    for (const c of candidates) {
      const r = { ...c, x: snap(c.x), y: snap(c.y) };
      if (free(r, others)) return r;
    }
  }
  return { x: snap(src.x + src.w + GAP * 2), y: snap(src.y), w, h };
}

/** Posições de `count` nós em `cols` colunas à direita de `lead` (canto superior esquerdo de cada um). */
export function teamSlots(lead: Rect, sizes: { w: number; h: number }[], cols = 2): { x: number; y: number }[] {
  const cw = Math.max(0, ...sizes.map((s) => s.w));
  const rows: number[] = [];
  sizes.forEach((s, i) => {
    const r = Math.floor(i / cols);
    rows[r] = Math.max(rows[r] ?? 0, s.h);
  });
  const x0 = lead.x + lead.w + GRID * 4;
  return sizes.map((_, i) => {
    const r = Math.floor(i / cols);
    const y = lead.y + rows.slice(0, r).reduce((a, b) => a + b + GAP, 0);
    return { x: snap(x0 + (i % cols) * (cw + GAP)), y: snap(y) };
  });
}
