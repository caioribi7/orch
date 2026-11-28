/**
 * Editor de código (CodeMirror 6) para as abas do nó Árvore de arquivos.
 * Ctrl+S salva; a linguagem vem da extensão; mídia abre no visualizador do nó Arquivo.
 */
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { EditorState, type Extension } from "@codemirror/state";
import { EditorView, keymap, lineNumbers, highlightActiveLine, drawSelection, rectangularSelection, crosshairCursor } from "@codemirror/view";
import { defaultKeymap, history, historyKeymap, indentWithTab } from "@codemirror/commands";
import { searchKeymap, highlightSelectionMatches, selectNextOccurrence } from "@codemirror/search";
import { syntaxHighlighting, defaultHighlightStyle, bracketMatching } from "@codemirror/language";
import { toast } from "@/design/ui/Toast";
import { FileBody, extOf, mediaKind } from "@/canvas/bodies";
import type { CanvasNode } from "@/core/model";
import { readFile, writeFile } from "./git";

async function language(path: string): Promise<Extension> {
  const e = extOf(path);
  if (["js", "jsx", "ts", "tsx", "mjs", "cjs"].includes(e))
    return (await import("@codemirror/lang-javascript")).javascript({ jsx: e.endsWith("x"), typescript: e.startsWith("t") });
  if (["md", "markdown"].includes(e)) return (await import("@codemirror/lang-markdown")).markdown();
  if (e === "py") return (await import("@codemirror/lang-python")).python();
  if (e === "rs") return (await import("@codemirror/lang-rust")).rust();
  if (e === "json") return (await import("@codemirror/lang-json")).json();
  if (["css", "scss"].includes(e)) return (await import("@codemirror/lang-css")).css();
  if (["html", "htm", "svelte", "vue"].includes(e)) return (await import("@codemirror/lang-html")).html();
  return [];
}

const theme = EditorView.theme({
  "&": { height: "100%", fontSize: "12.5px", background: "var(--orch-bg)", color: "var(--orch-fg)" },
  ".cm-scroller": { fontFamily: "var(--font-mono, ui-monospace, monospace)" },
  ".cm-gutters": { background: "var(--orch-surface)", color: "var(--orch-fg-3)", border: "none" },
  ".cm-activeLine, .cm-activeLineGutter": { background: "color-mix(in srgb, var(--orch-signal) 7%, transparent)" },
  ".cm-cursor": { borderLeftColor: "var(--orch-signal)" },
  "&.cm-focused .cm-selectionBackground, .cm-selectionBackground": { background: "color-mix(in srgb, var(--orch-signal) 25%, transparent) !important" },
  ".cm-panels": { background: "var(--orch-surface)", color: "var(--orch-fg)" },
});

export interface EditorHandle {
  selection(): string;
}

export function CodeEditor({ path, onDirty, onReady }: { path: string; onDirty: (dirty: boolean) => void; onReady: (h: EditorHandle | null) => void }) {
  const { t } = useTranslation();
  const box = useRef<HTMLDivElement>(null);
  const [missing, setMissing] = useState(false);
  const media = mediaKind(path) !== "other";

  useEffect(() => {
    if (media || !box.current) return;
    let view: EditorView | null = null;
    let alive = true;
    void (async () => {
      const [text, lang] = await Promise.all([readFile(path).catch(() => null), language(path)]);
      if (!alive || !box.current) return;
      if (text == null) return setMissing(true);
      let saved = text;
      const save = () => {
        const v = view!.state.doc.toString();
        writeFile(path, v)
          .then(() => {
            saved = v;
            onDirty(false);
            toast(t("code.saved"));
          })
          .catch((e) => toast(String(e)));
        return true;
      };
      view = new EditorView({
        parent: box.current,
        state: EditorState.create({
          doc: text,
          extensions: [
            lineNumbers(),
            history(),
            drawSelection(),
            // Multi-cursor: Alt+clique adiciona cursor, Alt+arrastar seleciona em coluna, Mod+D próxima ocorrência.
            EditorState.allowMultipleSelections.of(true),
            rectangularSelection(),
            crosshairCursor(),
            highlightActiveLine(),
            bracketMatching(),
            highlightSelectionMatches(),
            syntaxHighlighting(defaultHighlightStyle, { fallback: true }),
            keymap.of([{ key: "Mod-s", run: save, preventDefault: true }, { key: "Mod-d", run: selectNextOccurrence, preventDefault: true }, indentWithTab, ...defaultKeymap, ...historyKeymap, ...searchKeymap]),
            lang,
            theme,
            EditorView.updateListener.of((u) => u.docChanged && onDirty(u.state.doc.toString() !== saved)),
          ],
        }),
      });
      onReady({
        selection: () => {
          const s = view!.state.selection.main;
          return s.empty ? view!.state.doc.toString() : view!.state.sliceDoc(s.from, s.to);
        },
      });
    })();
    return () => {
      alive = false;
      view?.destroy();
      onReady(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path]);

  if (media) return <FileBody node={{ id: path, kind: "file", title: path, x: 0, y: 0, w: 0, h: 0, file: { path } } as CanvasNode} />;
  if (missing) return <p className="p-4 text-sm text-fg-3">{t("canvas.file.missing")}</p>;
  // Teclas ficam no editor (não viram atalhos do canvas).
  return <div ref={box} className="flex-1 min-h-0 overflow-hidden" onKeyDown={(e) => e.stopPropagation()} />;
}
