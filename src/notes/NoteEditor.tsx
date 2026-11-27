/** Editor cru da nota: CodeMirror 6 com Markdown, quebra de linha e o tema do ORCH. */
import { useEffect, useRef } from "react";
import { Compartment, EditorState } from "@codemirror/state";
import { EditorView, keymap, placeholder as cmPlaceholder, drawSelection } from "@codemirror/view";
import { defaultKeymap, history, historyKeymap, indentWithTab } from "@codemirror/commands";
import { markdown } from "@codemirror/lang-markdown";
import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import { tags } from "@lezer/highlight";

const highlight = HighlightStyle.define([
  { tag: tags.heading1, fontWeight: "700", fontSize: "1.3em", color: "var(--orch-fg)" },
  { tag: tags.heading2, fontWeight: "700", fontSize: "1.15em", color: "var(--orch-fg)" },
  { tag: [tags.heading3, tags.heading4, tags.heading5, tags.heading6], fontWeight: "700", color: "var(--orch-fg)" },
  { tag: tags.strong, fontWeight: "700" },
  { tag: tags.emphasis, fontStyle: "italic" },
  { tag: tags.strikethrough, textDecoration: "line-through" },
  { tag: [tags.link, tags.url], color: "var(--orch-signal)" },
  { tag: tags.monospace, color: "var(--orch-accent)" },
  { tag: [tags.processingInstruction, tags.meta, tags.contentSeparator], color: "var(--orch-fg-3)" },
  { tag: tags.quote, color: "var(--orch-fg-2)", fontStyle: "italic" },
  { tag: tags.list, color: "var(--orch-attention)" },
]);

const theme = EditorView.theme({
  "&": { height: "100%", fontSize: "var(--note-size, 14px)", backgroundColor: "transparent", color: "var(--orch-fg)" },
  ".cm-scroller": { fontFamily: "var(--note-font)", lineHeight: "1.6", overflow: "auto" },
  ".cm-content": { padding: "12px 14px", caretColor: "var(--orch-signal)" },
  "&.cm-focused": { outline: "none" },
  ".cm-cursor": { borderLeftColor: "var(--orch-signal)", borderLeftWidth: "2px" },
  ".cm-selectionBackground, &.cm-focused .cm-selectionBackground, ::selection": { backgroundColor: "color-mix(in srgb, var(--orch-signal) 28%, transparent) !important" },
  ".cm-placeholder": { color: "var(--orch-fg-3)" },
});

export function NoteEditor({
  value,
  readOnly,
  placeholder,
  autoFocus,
  onChange,
  onPasteImage,
}: {
  value: string;
  readOnly: boolean;
  placeholder: string;
  autoFocus?: boolean;
  onChange: (text: string) => void;
  onPasteImage: (blob: Blob) => Promise<string | null>;
}) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const ro = useRef(new Compartment());
  const cb = useRef({ onChange, onPasteImage });
  useEffect(() => {
    cb.current = { onChange, onPasteImage };
  });

  useEffect(() => {
    const v = new EditorView({
      parent: host.current!,
      state: EditorState.create({
        doc: value,
        extensions: [
          history(),
          drawSelection(),
          keymap.of([...defaultKeymap, ...historyKeymap, indentWithTab]),
          markdown(),
          syntaxHighlighting(highlight),
          EditorView.lineWrapping,
          cmPlaceholder(placeholder),
          theme,
          ro.current.of([EditorState.readOnly.of(readOnly), EditorView.editable.of(!readOnly)]),
          EditorView.updateListener.of((u) => {
            if (u.docChanged) cb.current.onChange(u.state.doc.toString());
          }),
          EditorView.domEventHandlers({
            paste(e, v) {
              const file = Array.from(e.clipboardData?.files ?? []).find((f) => f.type.startsWith("image/"));
              if (!file) return false;
              e.preventDefault();
              void cb.current.onPasteImage(file).then((src) => {
                if (!src) return;
                const at = v.state.selection.main;
                const ins = `![](${/\s/.test(src) ? `<${src}>` : src})`;
                v.dispatch({ changes: { from: at.from, to: at.to, insert: ins }, selection: { anchor: at.from + ins.length } });
              });
              return true;
            },
          }),
        ],
      }),
    });
    view.current = v;
    if (autoFocus) v.focus();
    return () => {
      v.destroy();
      view.current = null;
    };
    // Cria uma vez; mudanças de valor vindas de fora são aplicadas no efeito abaixo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Texto mudou fora do editor (ex.: recarregou do disco)
  useEffect(() => {
    const v = view.current;
    if (v && v.state.doc.toString() !== value) v.dispatch({ changes: { from: 0, to: v.state.doc.length, insert: value } });
  }, [value]);

  useEffect(() => {
    view.current?.dispatch({ effects: ro.current.reconfigure([EditorState.readOnly.of(readOnly), EditorView.editable.of(!readOnly)]) });
  }, [readOnly]);

  return <div ref={host} className="h-full" />;
}
