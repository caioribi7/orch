/**
 * Geometria e física dos cabos (puro, testado em cables.test.ts).
 *
 * Corda = integração de Verlet: cada partícula guarda a posição atual e a anterior; a velocidade é
 * a diferença das duas. A cada quadro: inércia + gravidade, depois várias passadas de "restrição"
 * (cada segmento volta ao comprimento de repouso, as pontas ficam presas) e por fim as partículas
 * são empurradas para fora dos nós (é assim que a corda desvia). Sem forças explícitas, é estável.
 */
import type { Rect } from "../camera";

export interface Pt {
  x: number;
  y: number;
}

export interface Rope {
  n: number;
  pos: Float64Array;
  prev: Float64Array;
}

const GRAVITY = 0.45;
const DAMPING = 0.94;
const ITERATIONS = 14;
const PAD = 10;

export const center = (r: Rect): Pt => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });

/** Ponto da borda de `r` na direção de `toward` (saindo do centro). */
export function anchorOn(r: Rect, toward: Pt): Pt {
  const c = center(r);
  const dx = toward.x - c.x;
  const dy = toward.y - c.y;
  if (!dx && !dy) return c;
  const t = Math.min(dx ? r.w / 2 / Math.abs(dx) : Infinity, dy ? r.h / 2 / Math.abs(dy) : Infinity);
  return { x: c.x + dx * Math.min(t, 1), y: c.y + dy * Math.min(t, 1) };
}

export function segmentsFor(a: Pt, b: Pt): number {
  return Math.max(8, Math.min(28, Math.round(Math.hypot(b.x - a.x, b.y - a.y) / 36)));
}

export function makeRope(a: Pt, b: Pt, n = segmentsFor(a, b)): Rope {
  const pos = new Float64Array(n * 2);
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    pos[i * 2] = a.x + (b.x - a.x) * t;
    pos[i * 2 + 1] = a.y + (b.y - a.y) * t;
  }
  return { n, pos, prev: pos.slice() };
}

/** Comprimento total em repouso: um pouco maior que a distância, para a corda cair. */
export function restLength(a: Pt, b: Pt, via?: Pt): number {
  // Folga: 7% + até 24 px (menos em trechos curtos, para não formar laço).
  const slack = (d: number) => d * 1.07 + Math.min(24, d * 0.15);
  if (!via) return slack(Math.hypot(b.x - a.x, b.y - a.y));
  return slack(Math.hypot(via.x - a.x, via.y - a.y)) + slack(Math.hypot(b.x - via.x, b.y - via.y));
}

/**
 * Avança um quadro. `pin` prende a partícula do meio (cable tie). Devolve o maior deslocamento
 * do quadro (para saber quando a corda parou).
 */
export function stepRope(r: Rope, a: Pt, b: Pt, obstacles: Rect[], pin?: Pt): number {
  const { n, pos, prev } = r;
  // A partícula presa no tie fica na proporção certa: trecho curto até o tie = poucas partículas
  // (senão sobraria corda de um lado e ela faria um laço).
  const mid = pin ? pinIndex(n, a, b, pin) : n >> 1;
  const seg = restLength(a, b, pin) / (n - 1);
  let moved = 0;
  for (let i = 1; i < n - 1; i++) {
    const x = pos[i * 2]!;
    const y = pos[i * 2 + 1]!;
    const vx = (x - prev[i * 2]!) * DAMPING;
    const vy = (y - prev[i * 2 + 1]!) * DAMPING;
    prev[i * 2] = x;
    prev[i * 2 + 1] = y;
    pos[i * 2] = x + vx;
    pos[i * 2 + 1] = y + vy + GRAVITY;
  }
  for (let k = 0; k < ITERATIONS; k++) {
    pos[0] = a.x;
    pos[1] = a.y;
    pos[(n - 1) * 2] = b.x;
    pos[(n - 1) * 2 + 1] = b.y;
    if (pin) {
      pos[mid * 2] = pin.x;
      pos[mid * 2 + 1] = pin.y;
    }
    for (let i = 0; i < n - 1; i++) {
      const ax = pos[i * 2]!;
      const ay = pos[i * 2 + 1]!;
      const bx = pos[i * 2 + 2]!;
      const by = pos[i * 2 + 3]!;
      const dx = bx - ax;
      const dy = by - ay;
      const d = Math.hypot(dx, dy) || 1e-6;
      if (d <= seg) continue; // corda não empurra, só puxa (fica frouxa)
      const diff = (d - seg) / d / 2;
      const fixedA = i === 0 || (pin && i === mid);
      const fixedB = i + 1 === n - 1 || (pin && i + 1 === mid);
      const wa = fixedA ? 0 : fixedB ? 2 : 1;
      const wb = fixedB ? 0 : fixedA ? 2 : 1;
      pos[i * 2] = ax + dx * diff * wa;
      pos[i * 2 + 1] = ay + dy * diff * wa;
      pos[i * 2 + 2] = bx - dx * diff * wb;
      pos[i * 2 + 3] = by - dy * diff * wb;
    }
    // Desvio: tira as partículas do meio de dentro dos nós (as perto das pontas ficam livres).
    if (k === ITERATIONS - 1 || k % 4 === 3) {
      for (let i = 2; i < n - 2; i++) {
        if (pin && i === mid) continue;
        const x = pos[i * 2]!;
        const y = pos[i * 2 + 1]!;
        for (const o of obstacles) {
          const l = o.x - PAD;
          const t = o.y - PAD;
          const rr = o.x + o.w + PAD;
          const bb = o.y + o.h + PAD;
          if (x <= l || x >= rr || y <= t || y >= bb) continue;
          const dl = x - l;
          const dr = rr - x;
          const dt = y - t;
          const db = bb - y;
          const m = Math.min(dl, dr, dt, db);
          if (m === dl) pos[i * 2] = l;
          else if (m === dr) pos[i * 2] = rr;
          else if (m === dt) pos[i * 2 + 1] = t;
          else pos[i * 2 + 1] = bb;
          break;
        }
      }
    }
  }
  for (let i = 1; i < n - 1; i++) {
    moved = Math.max(moved, Math.abs(pos[i * 2]! - prev[i * 2]!), Math.abs(pos[i * 2 + 1]! - prev[i * 2 + 1]!));
  }
  return moved;
}

export function ropePoints(r: Rope): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i < r.n; i++) out.push({ x: r.pos[i * 2]!, y: r.pos[i * 2 + 1]! });
  return out;
}

export function pinIndex(n: number, a: Pt, b: Pt, pin: Pt): number {
  const d1 = Math.hypot(pin.x - a.x, pin.y - a.y);
  const d2 = Math.hypot(b.x - pin.x, b.y - pin.y);
  return Math.max(1, Math.min(n - 2, Math.round(((n - 1) * d1) / (d1 + d2 || 1))));
}

/** Caminho suave pelas partículas (curvas quadráticas entre os pontos médios). */
export function smoothPath(pts: Pt[]): string {
  if (pts.length < 2) return "";
  const f = (v: number) => v.toFixed(1);
  let d = `M${f(pts[0]!.x)} ${f(pts[0]!.y)}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const p = pts[i]!;
    const q = pts[i + 1]!;
    d += ` Q${f(p.x)} ${f(p.y)} ${f((p.x + q.x) / 2)} ${f((p.y + q.y) / 2)}`;
  }
  const last = pts[pts.length - 1]!;
  return `${d} L${f(last.x)} ${f(last.y)}`;
}

/**
 * Estilo circuito: sai pela borda voltada para o outro nó, faz no máximo duas curvas (um "Z")
 * e chega pela borda oposta.
 */
export function circuitPoints(ra: Rect, rb: Rect): Pt[] {
  const ca = center(ra);
  const cb = center(rb);
  const horizontal = Math.abs(cb.x - ca.x) - (ra.w + rb.w) / 2 >= Math.abs(cb.y - ca.y) - (ra.h + rb.h) / 2;
  if (horizontal) {
    const right = cb.x >= ca.x;
    const a = { x: right ? ra.x + ra.w : ra.x, y: ca.y };
    const b = { x: right ? rb.x : rb.x + rb.w, y: cb.y };
    if (Math.abs(a.y - b.y) < 1) return [a, b];
    const mx = (a.x + b.x) / 2;
    return [a, { x: mx, y: a.y }, { x: mx, y: b.y }, b];
  }
  const down = cb.y >= ca.y;
  const a = { x: ca.x, y: down ? ra.y + ra.h : ra.y };
  const b = { x: cb.x, y: down ? rb.y : rb.y + rb.h };
  if (Math.abs(a.x - b.x) < 1) return [a, b];
  const my = (a.y + b.y) / 2;
  return [a, { x: a.x, y: my }, { x: b.x, y: my }, b];
}

/** Linha reta com cantos arredondados (raio `r`). */
export function roundedPath(pts: Pt[], r = 12): string {
  const f = (v: number) => v.toFixed(1);
  if (pts.length < 3) return pts.length === 2 ? `M${f(pts[0]!.x)} ${f(pts[0]!.y)} L${f(pts[1]!.x)} ${f(pts[1]!.y)}` : "";
  let d = `M${f(pts[0]!.x)} ${f(pts[0]!.y)}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const p = pts[i - 1]!;
    const c = pts[i]!;
    const n = pts[i + 1]!;
    const r1 = Math.min(r, Math.hypot(c.x - p.x, c.y - p.y) / 2, Math.hypot(n.x - c.x, n.y - c.y) / 2);
    const u = unit(p, c);
    const v = unit(c, n);
    d += ` L${f(c.x - u.x * r1)} ${f(c.y - u.y * r1)} Q${f(c.x)} ${f(c.y)} ${f(c.x + v.x * r1)} ${f(c.y + v.y * r1)}`;
  }
  const last = pts[pts.length - 1]!;
  return `${d} L${f(last.x)} ${f(last.y)}`;
}

function unit(a: Pt, b: Pt): Pt {
  const d = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  return { x: (b.x - a.x) / d, y: (b.y - a.y) / d };
}

/** Interseção de dois segmentos (ou null). */
export function segmentHit(p1: Pt, p2: Pt, q1: Pt, q2: Pt): Pt | null {
  const d = (p2.x - p1.x) * (q2.y - q1.y) - (p2.y - p1.y) * (q2.x - q1.x);
  if (Math.abs(d) < 1e-9) return null;
  const t = ((q1.x - p1.x) * (q2.y - q1.y) - (q1.y - p1.y) * (q2.x - q1.x)) / d;
  const u = ((q1.x - p1.x) * (p2.y - p1.y) - (q1.y - p1.y) * (p2.x - p1.x)) / d;
  if (t < 0 || t > 1 || u < 0 || u > 1) return null;
  return { x: p1.x + (p2.x - p1.x) * t, y: p1.y + (p2.y - p1.y) * t };
}

/** Onde o traço (a→b) cruza a polilinha, ou null. */
export function crossing(a: Pt, b: Pt, line: Pt[]): Pt | null {
  for (let i = 0; i < line.length - 1; i++) {
    const h = segmentHit(a, b, line[i]!, line[i + 1]!);
    if (h) return h;
  }
  return null;
}
