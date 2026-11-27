/**
 * Geometria do Desenho (funções puras, testadas em draw.test.ts).
 *
 * Tudo trabalha em coordenadas locais do nó (0..w, 0..h). Pontos guardados no modelo são
 * normalizados (0..1) para que redimensionar o nó estique o desenho.
 */
import type { ShapeKind } from "@/core/model";

export interface Pt {
  x: number;
  y: number;
  /** Pressão 0..1 (caneta). Mouse = 0.5. */
  p?: number;
}

const f = (n: number) => Math.round(n * 10) / 10;
const poly = (pts: [number, number][]) => `M${pts.map(([x, y]) => `${f(x)} ${f(y)}`).join("L")}Z`;

/** Caminho SVG das formas fechadas, dentro da caixa (já descontada a metade do traço). */
export function shapePath(shape: ShapeKind, w: number, h: number, inset: number, radius = 0): string {
  const x0 = inset;
  const y0 = inset;
  const x1 = Math.max(x0 + 1, w - inset);
  const y1 = Math.max(y0 + 1, h - inset);
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  const rw = (x1 - x0) / 2;
  const rh = (y1 - y0) / 2;
  switch (shape) {
    case "rect": {
      const r = Math.max(0, Math.min(radius, rw, rh));
      if (!r) return poly([[x0, y0], [x1, y0], [x1, y1], [x0, y1]]);
      return `M${f(x0 + r)} ${f(y0)}H${f(x1 - r)}A${f(r)} ${f(r)} 0 0 1 ${f(x1)} ${f(y0 + r)}V${f(y1 - r)}A${f(r)} ${f(r)} 0 0 1 ${f(x1 - r)} ${f(y1)}H${f(x0 + r)}A${f(r)} ${f(r)} 0 0 1 ${f(x0)} ${f(y1 - r)}V${f(y0 + r)}A${f(r)} ${f(r)} 0 0 1 ${f(x0 + r)} ${f(y0)}Z`;
    }
    case "ellipse":
      return `M${f(x0)} ${f(cy)}A${f(rw)} ${f(rh)} 0 1 0 ${f(x1)} ${f(cy)}A${f(rw)} ${f(rh)} 0 1 0 ${f(x0)} ${f(cy)}Z`;
    case "diamond":
      return poly([[cx, y0], [x1, cy], [cx, y1], [x0, cy]]);
    case "triangle":
      return poly([[cx, y0], [x1, y1], [x0, y1]]);
    case "hexagon": {
      const k = rw * 0.5;
      return poly([[x0 + k, y0], [x1 - k, y0], [x1, cy], [x1 - k, y1], [x0 + k, y1], [x0, cy]]);
    }
    case "star": {
      const pts: [number, number][] = [];
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        const k = i % 2 ? 0.45 : 1;
        pts.push([cx + Math.cos(a) * rw * k, cy + rh * 0.1 + Math.sin(a) * rh * k * 1.05]);
      }
      return poly(pts);
    }
    case "cloud": {
      // Seis "bolhas" em volta de uma elipse: arcos grandes ligando pontos da elipse.
      const n = 7;
      const pts = Array.from({ length: n }, (_, i) => {
        const a = (i / n) * Math.PI * 2 + Math.PI / 2;
        return [cx + Math.cos(a) * rw * 0.82, cy + Math.sin(a) * rh * 0.72] as [number, number];
      });
      let d = `M${f(pts[0]![0])} ${f(pts[0]![1])}`;
      for (let i = 0; i < n; i++) {
        const [ax, ay] = pts[i]!;
        const [bx, by] = pts[(i + 1) % n]!;
        const r = Math.hypot(bx - ax, by - ay) * 0.62;
        d += `A${f(r)} ${f(r)} 0 0 1 ${f(bx)} ${f(by)}`;
      }
      return `${d}Z`;
    }
    case "blockArrow": {
      const head = Math.min(rw * 0.9, (y1 - y0) * 0.9);
      const t0 = y0 + (y1 - y0) * 0.28;
      const t1 = y1 - (y1 - y0) * 0.28;
      return poly([[x0, t0], [x1 - head, t0], [x1 - head, y0], [x1, cy], [x1 - head, y1], [x1 - head, t1], [x0, t1]]);
    }
    default:
      return "";
  }
}

/** Ponta de seta (triângulo cheio) na ponta (x2,y2) de um segmento. */
export function arrowHead(x1: number, y1: number, x2: number, y2: number, width: number): string {
  const a = Math.atan2(y2 - y1, x2 - x1);
  const len = Math.max(10, width * 4);
  const spread = Math.PI / 7;
  const p1: [number, number] = [x2 - Math.cos(a - spread) * len, y2 - Math.sin(a - spread) * len];
  const p2: [number, number] = [x2 - Math.cos(a + spread) * len, y2 - Math.sin(a + spread) * len];
  return poly([[x2, y2], p1, p2]);
}

/**
 * Contorno de um traço de pincel com pressão: um polígono cheio cuja largura acompanha a
 * pressão de cada ponto. Suaviza com curvas quadráticas pelos pontos médios.
 */
export function strokeOutline(points: Pt[], width: number): string {
  if (!points.length) return "";
  // Pressão 0.5 (mouse) = largura exata; caneta varia de ~35% a ~165%.
  const r = (pt: Pt) => (width * (0.35 + 0.65 * (pt.p ?? 0.5) * 2)) / 2;
  if (points.length === 1) {
    const p = points[0]!;
    const rad = Math.max(0.5, r(p));
    return `M${f(p.x - rad)} ${f(p.y)}a${f(rad)} ${f(rad)} 0 1 0 ${f(rad * 2)} 0a${f(rad)} ${f(rad)} 0 1 0 ${f(-rad * 2)} 0Z`;
  }
  const left: [number, number][] = [];
  const right: [number, number][] = [];
  for (let i = 0; i < points.length; i++) {
    const a = points[Math.max(0, i - 1)]!;
    const b = points[Math.min(points.length - 1, i + 1)]!;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    const p = points[i]!;
    const rad = Math.max(0.4, r(p));
    left.push([p.x + nx * rad, p.y + ny * rad]);
    right.push([p.x - nx * rad, p.y - ny * rad]);
  }
  const ring = [...left, ...right.reverse()];
  let d = `M${f(ring[0]![0])} ${f(ring[0]![1])}`;
  for (let i = 1; i < ring.length; i++) {
    const [x, y] = ring[i]!;
    const [nx, ny] = ring[(i + 1) % ring.length]!;
    d += `Q${f(x)} ${f(y)} ${f((x + nx) / 2)} ${f((y + ny) / 2)}`;
  }
  return `${d}Z`;
}

/** Remove pontos quase colineares (Ramer–Douglas–Peucker). */
export function simplify(points: Pt[], eps: number): Pt[] {
  if (points.length < 3) return points;
  const a = points[0]!;
  const b = points[points.length - 1]!;
  let best = -1;
  let dist = 0;
  for (let i = 1; i < points.length - 1; i++) {
    const d = segDist(points[i]!, a, b);
    if (d > dist) {
      dist = d;
      best = i;
    }
  }
  if (dist <= eps) return [a, b];
  return [...simplify(points.slice(0, best + 1), eps).slice(0, -1), ...simplify(points.slice(best), eps)];
}

function segDist(p: Pt, a: Pt, b: Pt): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const l2 = dx * dx + dy * dy;
  const t = l2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2)) : 0;
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function bboxOf(points: Pt[]): Box {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const p of points) {
    x0 = Math.min(x0, p.x);
    y0 = Math.min(y0, p.y);
    x1 = Math.max(x1, p.x);
    y1 = Math.max(y1, p.y);
  }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

export type Recognized =
  | { shape: "line"; from: Pt; to: Pt }
  | { shape: "rect" | "ellipse" | "triangle" | "diamond"; box: Box }
  | null;

/**
 * Smart Draw: reconhece um traço à mão livre.
 * - aberto e quase reto → linha;
 * - fechado → retângulo, elipse, triângulo ou losango (o que encaixar melhor);
 * - senão null (fica como traço de pincel).
 */
export function recognize(points: Pt[]): Recognized {
  if (points.length < 4) return null;
  const box = bboxOf(points);
  const size = Math.max(box.w, box.h);
  if (size < 12) return null;
  let length = 0;
  for (let i = 1; i < points.length; i++) length += Math.hypot(points[i]!.x - points[i - 1]!.x, points[i]!.y - points[i - 1]!.y);
  const first = points[0]!;
  const last = points[points.length - 1]!;
  const gap = Math.hypot(last.x - first.x, last.y - first.y);

  if (gap / length > 0.92) return { shape: "line", from: first, to: last };
  if (gap > size * 0.3) return null; // aberto e torto: rabisco

  const cx = box.x + box.w / 2;
  const cy = box.y + box.h / 2;
  const rw = Math.max(1, box.w / 2);
  const rh = Math.max(1, box.h / 2);
  const tol = Math.min(box.w, box.h) * 0.12 + 2;

  // Quanto os pontos ficam nas bordas da caixa (retângulo)?
  const nearEdge =
    points.filter((p) => Math.min(Math.abs(p.x - box.x), Math.abs(p.x - box.x - box.w), Math.abs(p.y - box.y), Math.abs(p.y - box.y - box.h)) <= tol).length /
    points.length;
  // Quanto os pontos ficam numa elipse inscrita?
  const ellErr = points.reduce((s, p) => s + Math.abs(Math.hypot((p.x - cx) / rw, (p.y - cy) / rh) - 1), 0) / points.length;

  const corners = simplify(points, size * 0.09);
  // Fechado: o último ponto repete (ou quase) o primeiro.
  const ring = corners.length > 2 && Math.hypot(corners[0]!.x - corners[corners.length - 1]!.x, corners[0]!.y - corners[corners.length - 1]!.y) < size * 0.3 ? corners.slice(0, -1) : corners;

  if (ring.length === 3) return { shape: "triangle", box };
  if (ring.length === 4) {
    // Losango: os cantos ficam no meio dos lados da caixa.
    const mid = ring.every((p) => Math.abs(p.x - cx) < box.w * 0.22 || Math.abs(p.y - cy) < box.h * 0.22);
    if (mid && nearEdge < 0.6) return { shape: "diamond", box };
  }
  if (nearEdge >= 0.8 && ellErr > 0.08) return { shape: "rect", box };
  if (ellErr < 0.16) return { shape: "ellipse", box };
  if (nearEdge >= 0.7) return { shape: "rect", box };
  return null;
}

/** Normaliza pontos de mundo para 0..1 dentro da caixa (pen: x,y,p). */
export function normalizePen(points: Pt[], box: Box): number[] {
  const out: number[] = [];
  for (const p of points) {
    out.push(box.w ? +((p.x - box.x) / box.w).toFixed(4) : 0.5, box.h ? +((p.y - box.y) / box.h).toFixed(4) : 0.5, +(p.p ?? 0.5).toFixed(2));
  }
  return out;
}

/** Desfaz normalizePen para a caixa atual do nó. */
export function denormalizePen(values: number[], w: number, h: number, pad: number): Pt[] {
  const pts: Pt[] = [];
  const iw = Math.max(0, w - pad * 2);
  const ih = Math.max(0, h - pad * 2);
  for (let i = 0; i + 2 < values.length; i += 3) pts.push({ x: pad + values[i]! * iw, y: pad + values[i + 1]! * ih, p: values[i + 2]! });
  return pts;
}

/** Formas fechadas que aceitam preenchimento. */
export const CLOSED: ShapeKind[] = ["rect", "ellipse", "diamond", "triangle", "hexagon", "star", "cloud", "blockArrow"];
