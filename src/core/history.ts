/**
 * Desfazer/refazer por snapshots.
 *
 * Ideia: o documento do canvas é imutável (cada mudança gera um objeto novo, reaproveitando
 * as partes que não mudaram). Então "desfazer" é só voltar para o snapshot anterior.
 * Isso é mais simples e menos sujeito a bug do que escrever um `undo()` à mão para cada ação.
 *
 * Gestos contínuos (arrastar, redimensionar) não geram um passo por pixel:
 * a tela atualiza o documento "ao vivo" e só no fim do gesto chamamos `commit` com o
 * snapshot de ANTES do gesto. Resultado: um Ctrl+Z desfaz o arraste inteiro.
 */

export interface History<T> {
  past: T[];
  future: T[];
}

export const HISTORY_LIMIT = 200;

export function emptyHistory<T>(): History<T> {
  return { past: [], future: [] };
}

/** Registra que `before` virou o estado atual. Limpa o "refazer". */
export function record<T>(h: History<T>, before: T): History<T> {
  const past = [...h.past, before];
  if (past.length > HISTORY_LIMIT) past.shift();
  return { past, future: [] };
}

export function undo<T>(h: History<T>, current: T): { history: History<T>; value: T } | null {
  const prev = h.past[h.past.length - 1];
  if (prev === undefined) return null;
  return {
    history: { past: h.past.slice(0, -1), future: [current, ...h.future] },
    value: prev,
  };
}

export function redo<T>(h: History<T>, current: T): { history: History<T>; value: T } | null {
  const next = h.future[0];
  if (next === undefined) return null;
  return {
    history: { past: [...h.past, current], future: h.future.slice(1) },
    value: next,
  };
}
