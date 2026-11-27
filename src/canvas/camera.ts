/**
 * Matemática da câmera.
 *
 * Convenção: tela = mundo * zoom + (cam.x, cam.y)
 *            mundo = (tela - (cam.x, cam.y)) / zoom
 *
 * O canvas inteiro é UM elemento com `transform: translate(x, y) scale(zoom)`.
 * Mover ou dar zoom só troca esse transform: a GPU faz o resto, sem re-renderizar os nós.
 */
import type { Camera } from "@/core/model";

export const MIN_ZOOM = 0.1;
export const MAX_ZOOM = 4;

export interface Point {
  x: number;
  y: number;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const clampZoom = (z: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z));

export function screenToWorld(cam: Camera, p: Point): Point {
  return { x: (p.x - cam.x) / cam.zoom, y: (p.y - cam.y) / cam.zoom };
}

export function worldToScreen(cam: Camera, p: Point): Point {
  return { x: p.x * cam.zoom + cam.x, y: p.y * cam.zoom + cam.y };
}

/** Zoom mantendo o ponto `anchor` (em coordenadas de tela) parado sob o cursor. */
export function zoomAt(cam: Camera, anchor: Point, nextZoom: number): Camera {
  const zoom = clampZoom(nextZoom);
  const world = screenToWorld(cam, anchor);
  return { zoom, x: anchor.x - world.x * zoom, y: anchor.y - world.y * zoom };
}

export function panBy(cam: Camera, dx: number, dy: number): Camera {
  return { ...cam, x: cam.x + dx, y: cam.y + dy };
}

/** Câmera que enquadra `bounds` num viewport de `vw`×`vh`, com margem. */
export function fitBounds(bounds: Rect, vw: number, vh: number, padding = 80, maxZoom = 1): Camera {
  const zoom = clampZoom(
    Math.min((vw - padding * 2) / Math.max(bounds.w, 1), (vh - padding * 2) / Math.max(bounds.h, 1), maxZoom),
  );
  return {
    zoom,
    x: vw / 2 - (bounds.x + bounds.w / 2) * zoom,
    y: vh / 2 - (bounds.y + bounds.h / 2) * zoom,
  };
}

export function boundsOf(rects: Rect[]): Rect | null {
  if (rects.length === 0) return null;
  let x1 = Infinity,
    y1 = Infinity,
    x2 = -Infinity,
    y2 = -Infinity;
  for (const r of rects) {
    x1 = Math.min(x1, r.x);
    y1 = Math.min(y1, r.y);
    x2 = Math.max(x2, r.x + r.w);
    y2 = Math.max(y2, r.y + r.h);
  }
  return { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
}

export function rectFromPoints(a: Point, b: Point): Rect {
  return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) };
}

export function intersects(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}
