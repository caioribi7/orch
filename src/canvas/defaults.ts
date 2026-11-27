/**
 * Padrões de novo elemento: "Usar como padrão para novos …" copia tamanho, cor e o estilo do nó
 * (fonte da nota, tamanho do texto, traço do desenho, tema/fonte do terminal) para as
 * preferências; nós novos do mesmo tipo nascem assim. Fica em ~/.orch/state.json (ui.nodeDefaults).
 */
import type { CanvasNode, NodeDefaults, NodeKind, TerminalConfig } from "@/core/model";
import { useApp } from "@/state/appStore";

export function defaultsFor(kind: NodeKind): NodeDefaults | undefined {
  return useApp.getState().ui.nodeDefaults?.[kind];
}

/** Extrai do nó o que vira padrão (só o que faz sentido para o tipo). */
export function extractDefaults(n: CanvasNode): NodeDefaults {
  const d: NodeDefaults = { w: n.w, h: n.h };
  if (n.color) d.color = n.color;
  if (n.kind === "note" && n.note) d.note = { fontFamily: n.note.fontFamily, fontSize: n.note.fontSize };
  if (n.kind === "text" && n.text) {
    const { content: _c, ...rest } = n.text;
    void _c;
    d.text = rest;
  }
  if (n.kind === "drawing" && n.draw) {
    const { points: _p, shape: _s, ...rest } = n.draw;
    void _p;
    void _s;
    d.draw = rest;
    // Desenho: o tamanho depende do traço, não faz sentido herdar.
    delete d.w;
    delete d.h;
  }
  if (n.kind === "terminal" && n.term) d.term = { theme: n.term.theme, fontSize: n.term.fontSize, fontFamily: n.term.fontFamily };
  return clean(d);
}

export function setDefaultsFrom(n: CanvasNode) {
  const ui = useApp.getState().ui;
  useApp.getState().setUi({ nodeDefaults: { ...ui.nodeDefaults, [n.kind]: extractDefaults(n) } });
}

export function clearDefaults(kind: NodeKind) {
  const all = { ...useApp.getState().ui.nodeDefaults };
  delete all[kind];
  useApp.getState().setUi({ nodeDefaults: all });
}

/** Aplica os padrões do tipo a um nó recém-criado (sem tocar na posição). */
export function applyDefaults<T extends CanvasNode>(n: T): T {
  const d = defaultsFor(n.kind);
  if (!d) return n;
  const out: T = { ...n };
  if (d.w) out.w = d.w;
  if (d.h) out.h = d.h;
  if (d.color) out.color = d.color;
  if (n.kind === "note" && d.note) out.note = { ...n.note, ...clean(d.note) };
  if (n.kind === "text" && d.text) out.text = { content: "", size: 20, ...n.text, ...clean(d.text) };
  if (n.kind === "drawing" && d.draw && n.draw) out.draw = { ...n.draw, ...clean(d.draw) };
  return out;
}

/** Padrões de terminal para quando o Quick Start cria a configuração. */
export function terminalDefaults(): Partial<TerminalConfig> {
  return clean(defaultsFor("terminal")?.term ?? {});
}

function clean<T extends object>(o: T): T {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T;
}
