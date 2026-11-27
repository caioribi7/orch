/**
 * Corpo do Binder: abas (uma por nota) + a página ativa.
 * - clique na aba vira a página; parar o mouse em cima pré-visualiza;
 * - arrastar a aba reordena; arrastar para fora do binder devolve a nota ao canvas;
 * - botão direito na aba: travar página, renomear, tirar do binder, apagar.
 */
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { BookOpen, Lock, LockOpen, LogOut, PencilLine, Plus, Trash2 } from "lucide-react";
import type { CanvasNode, Id } from "@/core/model";
import { useCanvas } from "@/state/canvasStore";
import { cx, openMenu } from "@/design/ui";
import { NoteBody, NoteHeaderActions, patchNote } from "@/notes/NoteBody";
import * as ctl from "./controller";
import { removeNodes } from "./ops";

const PAGE_COLORS = ["#22D3EE", "#F472B6", "#FBBF24", "#34D399", "#A78BFA", "#F87171", "#60A5FA", "#FB923C"];

export function pageColor(id: Id, binder: CanvasNode, fallback: string): string {
  if (binder.binder?.colors === "uniform") return binder.color ?? fallback;
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return PAGE_COLORS[h % PAGE_COLORS.length]!;
}

interface Drag {
  id: Id;
  x: number;
  y: number;
  moved: boolean;
  out: boolean;
  index: number;
}

export function BinderBody({ node, wsId, color }: { node: CanvasNode; wsId: Id; color: string }) {
  const { t } = useTranslation();
  const pages = node.binder?.pages ?? [];
  const nodes = useCanvas((s) => s.canvases[wsId]?.doc.nodes);
  const [preview, setPreview] = useState<Id | null>(null);
  // O gesto vive num ref (o pointerup de um clique rápido chega antes do re-render);
  // o state só serve para desenhar o feedback.
  const dragRef = useRef<Drag | null>(null);
  const [drag, setDragState] = useState<Drag | null>(null);
  const setDrag = (d: Drag | null) => {
    dragRef.current = d;
    setDragState(d);
  };
  const hoverTimer = useRef<number | undefined>(undefined);
  const stripRef = useRef<HTMLDivElement>(null);
  const previewing = preview && preview !== node.binder?.active && pages.includes(preview) ? preview : null;
  const shown = previewing ?? node.binder?.active;
  const page = shown ? nodes?.[shown] : undefined;

  const indexAt = (clientX: number) => {
    const tabs = Array.from(stripRef.current?.querySelectorAll<HTMLElement>("[data-tab]") ?? []);
    return tabs.filter((el) => {
      const r = el.getBoundingClientRect();
      return r.left + r.width / 2 < clientX && el.dataset.tab !== dragRef.current?.id;
    }).length;
  };

  const tabMenu = (e: React.MouseEvent, id: Id) => {
    e.preventDefault();
    e.stopPropagation();
    const p = nodes?.[id];
    if (!p) return;
    const locked = !!p.note?.readOnly;
    openMenu({
      x: e.clientX,
      y: e.clientY,
      items: [
        { label: locked ? t("binder.unlockPage") : t("binder.lockPage"), icon: locked ? <LockOpen size={14} /> : <Lock size={14} />, onSelect: () => patchNote(wsId, id, { readOnly: !locked || undefined }) },
        { label: t("common.rename"), icon: <PencilLine size={14} />, onSelect: () => void ctl.renameNode(id) },
        { label: t("binder.takeOut"), icon: <LogOut size={14} />, onSelect: () => ctl.releaseBinderPage(wsId, node.id, id, { x: node.x + node.w + 40, y: node.y }) },
        { type: "separator" },
        {
          label: t("common.delete"),
          icon: <Trash2 size={14} />,
          danger: true,
          onSelect: () => {
            const c = useCanvas.getState().canvases[wsId];
            if (c) useCanvas.getState().commit(wsId, removeNodes(c.doc, [id]));
          },
        },
      ],
    });
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col">
      <div
        ref={stripRef}
        role="tablist"
        aria-label={t("binder.pages")}
        className={cx("h-9 shrink-0 flex items-end gap-0.5 px-2 pt-1.5 border-b border-line-soft overflow-x-auto", drag?.out && "opacity-60")}
        onPointerDown={(e) => e.stopPropagation()}
      >
        {pages.map((id, i) => {
          const p = nodes?.[id];
          if (!p) return null;
          const c = pageColor(id, node, color);
          const active = id === node.binder?.active;
          const showDrop = drag?.moved && !drag.out && drag.index === i && drag.id !== id;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              data-tab={id}
              aria-selected={active}
              title={p.title}
              onPointerEnter={() => {
                window.clearTimeout(hoverTimer.current);
                if (!active && !drag) hoverTimer.current = window.setTimeout(() => setPreview(id), 350);
              }}
              onPointerLeave={() => {
                window.clearTimeout(hoverTimer.current);
                setPreview(null);
              }}
              onPointerDown={(e) => {
                if (e.button !== 0) return;
                e.currentTarget.setPointerCapture(e.pointerId);
                setDrag({ id, x: e.clientX, y: e.clientY, moved: false, out: false, index: i });
              }}
              onPointerMove={(e) => {
                const drag = dragRef.current;
                if (!drag || drag.id !== id) return;
                const moved = drag.moved || Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 5;
                if (!moved) return;
                const card = (e.currentTarget.closest("[data-node]") as HTMLElement | null)?.getBoundingClientRect();
                const out = !!card && (e.clientX < card.left - 8 || e.clientX > card.right + 8 || e.clientY < card.top - 8 || e.clientY > card.bottom + 8);
                setPreview(null);
                setDrag({ ...drag, moved, out, index: indexAt(e.clientX) });
              }}
              onPointerUp={(e) => {
                const d = dragRef.current;
                setDrag(null);
                if (!d || d.id !== id) return;
                if (!d.moved) return ctl.setBinderPage(wsId, node.id, id);
                if (d.out) {
                  const w = ctl.clientToWorld(e.clientX, e.clientY);
                  if (w) ctl.releaseBinderPage(wsId, node.id, id, { x: w.x - 40, y: w.y - 16 });
                } else {
                  ctl.moveBinderPage(wsId, node.id, id, d.index);
                }
              }}
              onPointerCancel={() => setDrag(null)}
              onContextMenu={(e) => tabMenu(e, id)}
              onKeyDown={(e) => {
                if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
                  const next = pages[(i + (e.key === "ArrowRight" ? 1 : -1) + pages.length) % pages.length]!;
                  ctl.setBinderPage(wsId, node.id, next);
                  (stripRef.current?.querySelector(`[data-tab="${next}"]`) as HTMLElement | null)?.focus();
                }
              }}
              tabIndex={active ? 0 : -1}
              style={{
                borderColor: active ? c : "transparent",
                background: active ? `color-mix(in srgb, ${c} 16%, var(--orch-node))` : `color-mix(in srgb, ${c} 7%, transparent)`,
                boxShadow: showDrop ? "inset 2px 0 0 var(--orch-accent)" : undefined,
              }}
              className={cx(
                "relative max-w-36 h-7 px-2.5 shrink-0 inline-flex items-center gap-1.5 rounded-t-md border border-b-0 text-xs select-none",
                active ? "text-fg font-semibold" : "text-fg-2 hover:text-fg",
                drag?.id === id && drag.moved && "opacity-50",
              )}
            >
              <span className="size-2 rounded-full shrink-0" style={{ background: c }} />
              <span className="truncate">{p.title}</span>
              {p.note?.readOnly && <Lock size={10} className="shrink-0 text-fg-3" aria-hidden />}
            </button>
          );
        })}
        <button
          type="button"
          aria-label={t("binder.newPage")}
          title={t("binder.newPage")}
          onClick={() => ctl.addBinderPage(wsId, node.id)}
          className="size-7 shrink-0 grid place-items-center rounded-md text-fg-3 hover:text-fg hover:bg-surface-2"
        >
          <Plus size={14} />
        </button>
        <span className="flex-1" />
        {page && !previewing && (
          <span className="self-center flex items-center">
            <NoteHeaderActions node={page} wsId={wsId} />
          </span>
        )}
      </div>

      {drag?.out && <div className="px-3 py-1 text-2xs text-accent bg-accent-soft">{t("binder.dropOutside")}</div>}

      {page ? (
        <div role="tabpanel" className={cx("flex-1 min-h-0 flex flex-col", previewing && "opacity-80")}>
          {previewing && <div className="px-3 pt-1.5 text-2xs uppercase tracking-wide text-fg-3">{t("binder.preview")}</div>}
          <NoteBody key={page.id} node={page} wsId={wsId} />
        </div>
      ) : (
        <div className="flex-1 grid place-items-center p-6 text-center">
          <div className="flex flex-col items-center gap-2 text-fg-3">
            <BookOpen size={26} style={{ color }} aria-hidden />
            <p className="text-sm max-w-56">{t("binder.empty")}</p>
          </div>
        </div>
      )}
    </div>
  );
}
