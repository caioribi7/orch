/**
 * Corpo do nó de Nota: modo formatado (padrão quando há texto) e modo cru (CodeMirror).
 * Duplo clique no formatado entra no cru; Esc volta. Botão direito numa tabela copia a tabela.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Eye, FileText, Lock, LockOpen, PencilLine } from "lucide-react";
import "katex/dist/katex.min.css";
import type { CanvasNode, Id, NoteConfig } from "@/core/model";
import { useCanvas } from "@/state/canvasStore";
import { updateNodes } from "@/canvas/ops";
import { openMenu, toast } from "@/design/ui";
import { useResolvedTheme } from "@/app/theme";
import { NoteEditor } from "./NoteEditor";
import { allowAsset, fileUrl, isAbsolutePath, loadNote, noteDir, savePastedImage, setNoteText, useNotes } from "./noteStore";
import { renderMarkdown, tableToMarkdown, tableToTsv } from "./markdown";

export function patchNote(wsId: Id, id: Id, patch: Partial<NoteConfig>) {
  const c = useCanvas.getState().canvases[wsId];
  if (!c) return;
  useCanvas.getState().commit(wsId, updateNodes(c.doc, [id], (n) => ({ ...n, note: { ...n.note, ...patch } })));
}

const FONT_STACK = '"Inter Variable", "Segoe UI", system-ui, sans-serif';

/** Botões no cabeçalho da nota: alternar cru/formatado e travar. */
export function NoteHeaderActions({ node, wsId }: { node: CanvasNode; wsId: Id }) {
  const { t } = useTranslation();
  const cfg = node.note ?? {};
  const raw = cfg.mode === "raw" && !cfg.readOnly;
  const btn = "shrink-0 size-6 grid place-items-center rounded-md text-fg-3 hover:text-fg hover:bg-surface-2";
  return (
    <>
      {cfg.path && (
        <span title={cfg.path} className="shrink-0 text-fg-3" aria-label={t("notes.external")}>
          <FileText size={13} />
        </span>
      )}
      <button
        type="button"
        className={btn}
        aria-pressed={!!cfg.readOnly}
        aria-label={cfg.readOnly ? t("notes.unlock") : t("notes.lock")}
        title={cfg.readOnly ? t("notes.unlock") : t("notes.lock")}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={() => patchNote(wsId, node.id, { readOnly: !cfg.readOnly || undefined })}
      >
        {cfg.readOnly ? <Lock size={13} /> : <LockOpen size={13} />}
      </button>
      {!cfg.readOnly && (
        <button
          type="button"
          className={btn}
          aria-label={raw ? t("notes.view") : t("notes.edit")}
          title={raw ? t("notes.view") : t("notes.edit")}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => patchNote(wsId, node.id, { mode: raw ? "view" : "raw" })}
        >
          {raw ? <Eye size={13} /> : <PencilLine size={13} />}
        </button>
      )}
    </>
  );
}

export function NoteBody({ node, wsId }: { node: CanvasNode; wsId: Id }) {
  const { t } = useTranslation();
  const cfg = node.note ?? {};
  const state = useNotes((s) => s.notes[node.id]);
  const [justOpened, setJustOpened] = useState(false);

  useEffect(() => {
    void loadNote(wsId, node.id);
  }, [wsId, node.id]);

  // Trocou o arquivo (ex.: "Salvar como…"): recarrega.
  const pathKey = cfg.path ?? "";
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    void loadNote(wsId, node.id, true);
  }, [pathKey, wsId, node.id]);

  const text = state?.text ?? "";
  const mode: "raw" | "view" = cfg.readOnly ? "view" : (cfg.mode ?? (text.trim() ? "view" : "raw"));
  const style = {
    "--note-font": cfg.fontFamily?.trim() ? `"${cfg.fontFamily.trim()}", ${FONT_STACK}` : FONT_STACK,
    "--note-size": `${cfg.fontSize ?? 14}px`,
  } as React.CSSProperties;

  if (!state?.loaded) return <div className="flex-1 grid place-items-center text-xs text-fg-3">{t("app.loading")}</div>;

  return (
    <div
      className="relative flex-1 min-h-0 rounded-b-lg overflow-hidden"
      style={style}
      onKeyDown={(e) => {
        if (e.key === "Escape" && mode === "raw" && text.trim()) {
          e.stopPropagation();
          patchNote(wsId, node.id, { mode: "view" });
        }
      }}
    >
      {state.error && <p className="absolute top-1 left-3 right-3 z-10 text-2xs text-danger truncate" role="alert">{state.error}</p>}
      {mode === "raw" ? (
        <div className="h-full" data-scrollable>
          <NoteEditor
            value={text}
            readOnly={!!cfg.readOnly}
            autoFocus={justOpened}
            placeholder={t("notes.placeholder")}
            onChange={(v) => setNoteText(wsId, node.id, v)}
            onPasteImage={async (blob) => {
              const src = await savePastedImage(wsId, cfg, blob);
              if (!src) toast(t("notes.pasteImageDesktop"));
              return src;
            }}
          />
        </div>
      ) : (
        <NoteView
          wsId={wsId}
          cfg={cfg}
          text={text}
          onEdit={() => {
            if (cfg.readOnly) return;
            setJustOpened(true);
            patchNote(wsId, node.id, { mode: "raw" });
          }}
        />
      )}
    </div>
  );
}

let mermaidSeq = 0;

function NoteView({ wsId, cfg, text, onEdit }: { wsId: Id; cfg: NoteConfig; text: string; onEdit: () => void }) {
  const { t } = useTranslation();
  const ref = useRef<HTMLDivElement>(null);
  const theme = useResolvedTheme();
  const [dir, setDir] = useState<string | null>(null);

  const extPath = cfg.path;
  useEffect(() => {
    let alive = true;
    void noteDir(wsId, { path: extPath }).then(async (d) => {
      if (extPath) await allowAsset(d);
      if (alive) setDir(d);
    });
    return () => {
      alive = false;
    };
  }, [wsId, extPath]);

  const html = useMemo(() => {
    if (dir == null) return "";
    return renderMarkdown(text, (src) => {
      const abs = isAbsolutePath(src) ? src : `${dir}/${src.replace(/^\.\//, "")}`;
      if (isAbsolutePath(src)) void allowAsset(src);
      return fileUrl(abs);
    });
  }, [text, dir]);

  // Mermaid: só carrega a biblioteca se a nota tiver diagrama.
  useEffect(() => {
    const el = ref.current;
    const blocks = el ? Array.from(el.querySelectorAll<HTMLElement>(".mermaid-src")) : [];
    if (!blocks.length) return;
    let alive = true;
    void import("mermaid").then(async ({ default: mermaid }) => {
      mermaid.initialize({ startOnLoad: false, securityLevel: "strict", theme: theme === "dark" ? "dark" : "default", fontFamily: "inherit" });
      for (const b of blocks) {
        if (!alive) return;
        const src = decodeURIComponent(b.dataset.src ?? "");
        try {
          const { svg } = await mermaid.render(`orch-mermaid-${++mermaidSeq}`, src);
          b.innerHTML = svg;
        } catch (e) {
          b.textContent = `Mermaid: ${String((e as Error)?.message ?? e).split("\n")[0]}`;
          b.classList.add("mermaid-error");
        }
      }
    });
    return () => {
      alive = false;
    };
  }, [html, theme]);

  const onClick = (e: React.MouseEvent) => {
    const a = (e.target as HTMLElement).closest("a");
    if (!a) return;
    e.preventDefault();
    const href = a.getAttribute("href");
    if (href && /^https?:|^mailto:/i.test(href)) void import("@tauri-apps/plugin-opener").then((m) => m.openUrl(href)).catch(() => window.open(href, "_blank", "noopener"));
  };

  const onContextMenu = (e: React.MouseEvent) => {
    const target = e.target as HTMLElement;
    const table = target.closest("table");
    if (!table) return;
    e.preventDefault();
    e.stopPropagation();
    const cell = target.closest("td,th");
    const copy = (s: string) => void navigator.clipboard.writeText(s).then(() => toast(t("notes.copied")));
    openMenu({
      x: e.clientX,
      y: e.clientY,
      items: [
        { type: "label", label: t("notes.table") },
        { label: t("notes.copyMarkdown"), onSelect: () => copy(tableToMarkdown(table)) },
        { label: t("notes.copyTsv"), onSelect: () => copy(tableToTsv(table)) },
        {
          label: t("notes.copyHtml"),
          onSelect: () => {
            const htmlBlob = new Blob([table.outerHTML], { type: "text/html" });
            const txt = new Blob([tableToTsv(table)], { type: "text/plain" });
            void navigator.clipboard.write([new ClipboardItem({ "text/html": htmlBlob, "text/plain": txt })]).then(() => toast(t("notes.copied")));
          },
        },
        ...(cell ? [{ label: t("notes.copyCell"), onSelect: () => copy((cell.textContent ?? "").trim()) }] : []),
      ],
    });
  };

  return (
    <div
      ref={ref}
      data-scrollable
      tabIndex={0}
      className="orch-md h-full overflow-auto px-4 py-3 outline-none"
      onDoubleClick={onEdit}
      onClick={onClick}
      onContextMenu={onContextMenu}
      onKeyDown={(e) => {
        if (e.key === "Enter" && !cfg.readOnly) {
          e.preventDefault();
          onEdit();
        }
      }}
      dangerouslySetInnerHTML={{ __html: html || `<p class="empty">${t("notes.emptyView")}</p>` }}
    />
  );
}
