/** Estilo atual da ferramenta Desenho (forma, cor, traço, preenchimento, Smart Draw). */
import { create } from "zustand";
import type { DrawConfig, ShapeKind } from "@/core/model";
import { defaultsFor } from "../defaults";

export const DRAW_COLORS = ["var(--orch-fg)", "#22D3EE", "#F472B6", "#FBBF24", "#34D399", "#A78BFA", "#F87171"];
export const WIDTHS = [1, 2, 3, 4, 6, 8, 12, 16];

export interface DrawStyle {
  shape: ShapeKind;
  stroke: string;
  width: number;
  fill: NonNullable<DrawConfig["fill"]>;
  radius: number;
  /** Smart Draw: traço à mão livre vira forma. */
  smart: boolean;
}

export const useDraw = create<DrawStyle & { set: (p: Partial<DrawStyle>) => void }>()((set) => ({
  shape: "rect",
  stroke: DRAW_COLORS[1]!,
  width: 3,
  fill: "none",
  radius: 12,
  smart: true,
  set: (p) => set(p),
}));

/** Estilo para um desenho novo: padrões salvos > ferramenta. */
export function styleFor(shape: ShapeKind): DrawConfig {
  const s = useDraw.getState();
  const d = defaultsFor("drawing")?.draw ?? {};
  return { shape, stroke: s.stroke, width: s.width, fill: s.fill, radius: s.radius, ...d };
}

/** Próxima espessura da lista (dir = 1 mais grosso, -1 mais fino). */
export function stepWidth(w: number, dir: 1 | -1): number {
  if (dir > 0) return WIDTHS.find((x) => x > w) ?? WIDTHS[WIDTHS.length - 1]!;
  return [...WIDTHS].reverse().find((x) => x < w) ?? WIDTHS[0]!;
}
