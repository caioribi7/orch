/** Corpos dos nós simples: Texto, Arquivo/mídia e Pasta (a árvore completa chega no passo 6). */
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ExternalLink, File, FileAudio, FileVideo, Folder, ImageOff } from "lucide-react";
import type { CanvasNode, Id, TextConfig } from "@/core/model";
import { useCanvas } from "@/state/canvasStore";
import { Badge, Button } from "@/design/ui";
import { allowAsset, fileUrl } from "@/notes/noteStore";
import { updateNodes } from "./ops";

export const DEFAULT_TEXT: TextConfig = { content: "", size: 20 };

const IMAGE = ["png", "jpg", "jpeg", "gif", "webp", "svg", "bmp", "avif", "ico"];
const VIDEO = ["mp4", "webm", "mov", "m4v", "ogv", "mkv"];
const AUDIO = ["mp3", "wav", "ogg", "m4a", "flac", "aac", "opus"];

export type MediaKind = "image" | "video" | "audio" | "pdf" | "other";
export const extOf = (p: string) => (/\.([^./\\]+)$/.exec(p)?.[1] ?? "").toLowerCase();
export const baseName = (p: string) => p.replace(/[\\/]+$/, "").split(/[\\/]/).pop() ?? p;

export function mediaKind(path: string): MediaKind {
  const e = extOf(path);
  if (IMAGE.includes(e)) return "image";
  if (VIDEO.includes(e)) return "video";
  if (AUDIO.includes(e)) return "audio";
  if (e === "pdf") return "pdf";
  return "other";
}

function commitText(wsId: Id, id: Id, patch: Partial<TextConfig>) {
  const c = useCanvas.getState().canvases[wsId];
  if (!c) return;
  useCanvas.getState().commit(wsId, updateNodes(c.doc, [id], (n) => ({ ...n, text: { ...DEFAULT_TEXT, ...n.text, ...patch } })));
}

/**
 * Bloco de texto livre. Duplo clique edita; Enter confirma, Shift+Enter quebra linha, Esc cancela.
 * Vazio = já abre editando.
 */
export function TextBody({
  node,
  wsId,
  selected,
  editing,
  setEditing,
}: {
  node: CanvasNode;
  wsId: Id;
  selected: boolean;
  editing: boolean;
  setEditing: (on: boolean) => void;
}) {
  // Nós de texto antigos (antes do passo 3) não têm `text`: o conteúdo era o título.
  const cfg = { ...DEFAULT_TEXT, content: node.text ? "" : node.title, ...node.text };
  // Vazio e sozinho na seleção (acabou de ser criado) = já abre editando. Com Ctrl+A não.
  const solo = useCanvas((s) => {
    const sel = s.canvases[wsId]?.selection;
    return sel?.length === 1 && sel[0] === node.id;
  });
  const isEditing = editing || (cfg.content === "" && selected && solo);
  const style: React.CSSProperties = {
    fontSize: cfg.size,
    color: cfg.color ?? "var(--orch-fg)",
    textAlign: cfg.align ?? "left",
    fontWeight: cfg.bold ? 700 : 500,
    lineHeight: 1.3,
  };

  if (isEditing) {
    return (
      <TextEditor
        initial={cfg.content}
        style={style}
        onDone={(value) => {
          if (value != null && value !== cfg.content) commitText(wsId, node.id, { content: value });
          setEditing(false);
        }}
      />
    );
  }

  return (
    <div
      style={style}
      className="w-full h-full overflow-hidden whitespace-pre-wrap break-words p-1 select-none"
    >
      {cfg.content}
    </div>
  );
}

/** Montado só durante a edição: o rascunho começa sempre do texto atual. */
function TextEditor({ initial, style, onDone }: { initial: string; style: React.CSSProperties; onDone: (value: string | null) => void }) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState(initial);
  const ref = useRef<HTMLTextAreaElement>(null);
  const finished = useRef(false);
  const finish = (value: string | null) => {
    if (finished.current) return;
    finished.current = true;
    onDone(value);
  };
  useEffect(() => {
    requestAnimationFrame(() => ref.current?.focus());
  }, []);
  return (
    <textarea
      ref={ref}
      value={draft}
      aria-label={t("canvas.kinds.text")}
      placeholder={t("canvas.textPlaceholder")}
      onChange={(e) => setDraft(e.target.value)}
      onPointerDown={(e) => e.stopPropagation()}
      onBlur={() => finish(draft)}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "Enter" && !e.shiftKey) {
          e.preventDefault();
          finish(draft);
        } else if (e.key === "Escape") {
          finish(null);
        }
      }}
      style={style}
      className="w-full h-full resize-none bg-transparent outline-none p-1 placeholder:text-fg-3"
    />
  );
}

/** Imagem, vídeo, áudio ou PDF a partir de um arquivo do disco. */
export function FileBody({ node }: { node: CanvasNode }) {
  const { t } = useTranslation();
  const path = node.file?.path ?? "";
  const kind = mediaKind(path);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    void allowAsset(path).then(() => alive && setReady(true));
    return () => {
      alive = false;
    };
  }, [path]);

  const open = () => void import("@tauri-apps/plugin-opener").then((m) => m.openPath(path)).catch(() => {});
  const stop = (e: React.PointerEvent) => e.stopPropagation();
  const src = ready ? fileUrl(path) : undefined;

  if (!path) return null;
  if (failed || kind === "other") {
    const Icon = failed ? ImageOff : File;
    return (
      <div className="flex-1 flex flex-col items-center justify-center gap-2 p-4 text-center text-sm text-fg-2" onPointerDown={stop}>
        <Icon size={28} className="text-fg-3" aria-hidden />
        <p className="font-semibold text-fg break-all">{baseName(path)}</p>
        <p className="text-2xs text-fg-3 break-all">{failed ? t("canvas.file.missing") : path}</p>
        <Button size="sm" onClick={open}>
          <ExternalLink size={13} /> {t("canvas.file.open")}
        </Button>
      </div>
    );
  }
  return (
    <div className="relative flex-1 min-h-0 rounded-b-lg overflow-hidden bg-[color-mix(in_srgb,var(--orch-bg)_60%,transparent)] grid place-items-center">
      {src && kind === "image" && (
        <img src={src} alt={baseName(path)} draggable={false} onError={() => setFailed(true)} className="max-w-full max-h-full object-contain select-none" />
      )}
      {src && kind === "video" && (
        <video src={src} controls onPointerDown={stop} onError={() => setFailed(true)} className="max-w-full max-h-full" aria-label={baseName(path)} />
      )}
      {src && kind === "audio" && (
        <div className="flex flex-col items-center gap-3 p-4 w-full" onPointerDown={stop}>
          <FileAudio size={30} className="text-signal" aria-hidden />
          <audio src={src} controls onError={() => setFailed(true)} className="w-full" aria-label={baseName(path)} />
        </div>
      )}
      {src && kind === "pdf" && <iframe src={src} title={baseName(path)} className="w-full h-full bg-white" onPointerDown={stop} />}
      {kind === "video" && !src && <FileVideo size={28} className="text-fg-3" />}
    </div>
  );
}

/** Pasta soltada no canvas: guarda o caminho; a árvore completa (navegar, editar, git) é do passo 6. */
export function FolderBody({ node }: { node: CanvasNode }) {
  const { t } = useTranslation();
  const path = node.file?.path;
  const open = () => path && void import("@tauri-apps/plugin-opener").then((m) => m.openPath(path)).catch(() => {});
  return (
    <div className="flex-1 flex flex-col items-center justify-center gap-3 p-4 text-center" onPointerDown={(e) => e.stopPropagation()}>
      <Folder size={30} className="text-signal" aria-hidden />
      {path ? <p className="text-xs text-fg-2 break-all max-w-80">{path}</p> : <p className="text-sm text-fg-2">{t("canvas.placeholder.fileTree")}</p>}
      {path && (
        <Button size="sm" onClick={open}>
          <ExternalLink size={13} /> {t("canvas.file.openFolder")}
        </Button>
      )}
      <Badge>{t("app.comingInStep", { step: 6 })}</Badge>
    </div>
  );
}

