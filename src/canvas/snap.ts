/**
 * Snap (encaixe).
 *
 * - Grade: posições e tamanhos arredondam para múltiplos de 20.
 * - Magnético (segurando Ctrl/⌘ ao arrastar): as bordas da seleção grudam nas bordas e centros
 *   dos vizinhos quando chegam perto. Devolve também as "guias" para desenhar na tela.
 */
import { GRID } from "@/core/model";
import type { Rect } from "./camera";

export const snapToGrid = (v: number, grid = GRID) => Math.round(v / grid) * grid;

export interface Guide {
  axis: "x" | "y";
  /** posição da linha no mundo */
  at: number;
  from: number;
  to: number;
}

export interface MagnetResult {
  dx: number;
  dy: number;
  guides: Guide[];
}

/**
 * Calcula o ajuste (dx, dy) que faz `moving` encaixar no vizinho mais próximo.
 * `threshold` já vem em unidades de mundo (ex.: 8px de tela / zoom).
 * Também alinha bordas coladas com um espaço de `gap` (preencher espaços entre nós).
 */
export function magneticSnap(moving: Rect, others: Rect[], threshold: number, gap = GRID): MagnetResult {
  const mx = [moving.x, moving.x + moving.w / 2, moving.x + moving.w];
  const my = [moving.y, moving.y + moving.h / 2, moving.y + moving.h];

  let bestX: { d: number; delta: number; at: number; o: Rect } | null = null;
  let bestY: { d: number; delta: number; at: number; o: Rect } | null = null;

  for (const o of others) {
    const ox = [o.x, o.x + o.w / 2, o.x + o.w, o.x - gap, o.x + o.w + gap];
    const oy = [o.y, o.y + o.h / 2, o.y + o.h, o.y - gap, o.y + o.h + gap];
    for (const a of mx)
      for (const b of ox) {
        const d = Math.abs(a - b);
        if (d <= threshold && (!bestX || d < bestX.d)) bestX = { d, delta: b - a, at: b, o };
      }
    for (const a of my)
      for (const b of oy) {
        const d = Math.abs(a - b);
        if (d <= threshold && (!bestY || d < bestY.d)) bestY = { d, delta: b - a, at: b, o };
      }
  }

  const guides: Guide[] = [];
  if (bestX) {
    const y1 = Math.min(moving.y, bestX.o.y);
    const y2 = Math.max(moving.y + moving.h, bestX.o.y + bestX.o.h);
    guides.push({ axis: "x", at: bestX.at, from: y1, to: y2 });
  }
  if (bestY) {
    const x1 = Math.min(moving.x, bestY.o.x);
    const x2 = Math.max(moving.x + moving.w, bestY.o.x + bestY.o.w);
    guides.push({ axis: "y", at: bestY.at, from: x1, to: x2 });
  }
  return { dx: bestX?.delta ?? 0, dy: bestY?.delta ?? 0, guides };
}
