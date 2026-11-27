/** Transforma um gesto de desenho (pontos em coordenadas de mundo) num nó "drawing". */
import { type CanvasNode, type DrawConfig, type ShapeKind, newId } from "@/core/model";
import { type Box, type Pt, bboxOf, normalizePen, recognize } from "./geometry";
import { drawPad } from "./DrawShape";

const DEFAULT_BOX = { w: 160, h: 120 };

function node(box: Box, draw: DrawConfig, title: string): CanvasNode {
  return { id: newId(), kind: "drawing", x: Math.round(box.x), y: Math.round(box.y), w: Math.max(8, Math.round(box.w)), h: Math.max(8, Math.round(box.h)), title, draw };
}

function lineNode(from: Pt, to: Pt, style: DrawConfig, shape: "line" | "arrow", title: string): CanvasNode | null {
  if (Math.hypot(to.x - from.x, to.y - from.y) < 6) return null;
  const cfg: DrawConfig = { ...style, shape };
  const pad = drawPad(cfg);
  const b = bboxOf([from, to]);
  const nx = (p: Pt) => (b.w ? (p.x - b.x) / b.w : 0.5);
  const ny = (p: Pt) => (b.h ? (p.y - b.y) / b.h : 0.5);
  cfg.points = [nx(from), ny(from), nx(to), ny(to)].map((v) => +v.toFixed(4));
  return node({ x: b.x - pad, y: b.y - pad, w: b.w + pad * 2, h: b.h + pad * 2 }, cfg, title);
}

/** Caixa de uma forma: arrastar define; clique simples usa o tamanho padrão. Shift = quadrado. */
export function shapeBox(start: Pt, end: Pt, square: boolean): Box {
  let w = end.x - start.x;
  let h = end.y - start.y;
  if (Math.abs(w) < 8 && Math.abs(h) < 8) return { x: start.x, y: start.y, ...DEFAULT_BOX, ...(square ? { h: DEFAULT_BOX.w } : {}) };
  if (square) {
    const s = Math.max(Math.abs(w), Math.abs(h));
    w = Math.sign(w || 1) * s;
    h = Math.sign(h || 1) * s;
  }
  return { x: Math.min(start.x, start.x + w), y: Math.min(start.y, start.y + h), w: Math.abs(w), h: Math.abs(h) };
}

/** Shift na linha/seta: trava em múltiplos de 45°. */
export function snapAngle(from: Pt, to: Pt): Pt {
  const a = Math.atan2(to.y - from.y, to.x - from.x);
  const step = Math.PI / 4;
  const s = Math.round(a / step) * step;
  const len = Math.hypot(to.x - from.x, to.y - from.y);
  return { x: from.x + Math.cos(s) * len, y: from.y + Math.sin(s) * len };
}

export function buildDrawing(
  shape: ShapeKind,
  style: DrawConfig,
  points: Pt[],
  opts: { smart: boolean; square: boolean; title: string },
): CanvasNode | null {
  if (!points.length) return null;
  const first = points[0]!;
  const last = points[points.length - 1]!;

  if (shape === "pen") {
    if (opts.smart) {
      const r = recognize(points);
      if (r?.shape === "line") return lineNode(r.from, r.to, style, "line", opts.title);
      if (r) return node(r.box, { ...style, shape: r.shape }, opts.title);
    }
    const b = bboxOf(points);
    const cfg: DrawConfig = { ...style, shape: "pen", points: normalizePen(points, b) };
    const pad = drawPad(cfg);
    return node({ x: b.x - pad, y: b.y - pad, w: b.w + pad * 2, h: b.h + pad * 2 }, cfg, opts.title);
  }
  if (shape === "line" || shape === "arrow") {
    const to = opts.square ? snapAngle(first, last) : last;
    return lineNode(first, to, style, shape, opts.title);
  }
  const { points: _p, ...rest } = style;
  void _p;
  return node(shapeBox(first, last, opts.square), { ...rest, shape }, opts.title);
}
