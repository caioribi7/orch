/** Regras puras da roda do mouse e do auto-scroll do canvas (testadas em canvas.test.ts). */
import type { UiPrefs } from "@/core/model";

/** A roda do mouse dá zoom com qual tecla? (Configurações → Canvas). */
export function isZoomWheel(e: { ctrlKey: boolean; metaKey: boolean; altKey: boolean }, mod: UiPrefs["zoomModifier"] = "any"): boolean {
  if (mod === "none") return !e.altKey; // roda sozinha dá zoom; Alt+roda passa a mover
  if (mod === "ctrl") return e.ctrlKey || e.metaKey;
  if (mod === "alt") return e.altKey;
  return e.ctrlKey || e.metaKey || e.altKey;
}

/** Velocidade (px/quadro) do auto-scroll quando o ponteiro está perto da borda. */
export function edgeSpeed(p: number, size: number, band = 40, max = 18): number {
  if (p < band) return Math.round(max * (1 - Math.max(0, p) / band));
  if (p > size - band) return -Math.round(max * (1 - Math.max(0, size - p) / band));
  return 0;
}
