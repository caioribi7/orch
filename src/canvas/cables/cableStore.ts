import { create } from "zustand";
import type { Id } from "@/core/model";
import type { Pt } from "./physics";

/** Forma atual de cada cabo (atualizada pela camada a cada quadro). Usada pelos cable ties. */
export const cablePolylines = new Map<Id, Pt[]>();

/** Cabos "com mensagem passando" até o instante `until` (animação pontilhada). */
export const useCablePulse = create<{ until: Record<Id, number> }>()(() => ({ until: {} }));

const PULSE_MS = 3500;

export function pulseEdges(ids: Id[]) {
  if (!ids.length) return;
  const until = Date.now() + PULSE_MS;
  useCablePulse.setState((s) => ({ until: { ...s.until, ...Object.fromEntries(ids.map((id) => [id, until])) } }));
  window.setTimeout(() => {
    useCablePulse.setState((s) => {
      const now = Date.now();
      const next = Object.fromEntries(Object.entries(s.until).filter(([, t]) => t > now));
      return { until: next };
    });
  }, PULSE_MS + 50);
}
