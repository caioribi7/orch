/**
 * Popover de conexões de um nó: lista a outra ponta de cada cabo, "ir até ela" e × para desligar.
 * Abre pelo selo de cabos no cabeçalho do nó.
 */
import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { Cable, Globe2, X } from "lucide-react";
import { useApp } from "@/state/appStore";
import { goToEnd, linkLabel, linksOf } from "./links";
import type { CanvasNode, Id } from "@/core/model";
import { useCanvas } from "@/state/canvasStore";
import { KIND_META } from "../kinds";
import { focusNode } from "../controller";
import { disconnectEdges, openConnections, useConnPopover } from "./actions";
import { edgesOf } from "./edges";

export function ConnectionsPopover() {
  const { t } = useTranslation();
  const open = useConnPopover((s) => s.open);
  const doc = useCanvas((s) => (open ? s.canvases[open.wsId]?.doc : undefined));
  const ref = useRef<HTMLDivElement>(null);
  const links = useApp((s) => s.links);

  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent && e.key !== "Escape") return;
      if (e instanceof PointerEvent && ref.current?.contains(e.target as Node)) return;
      useConnPopover.setState({ open: null });
    };
    window.addEventListener("pointerdown", close, true);
    window.addEventListener("keydown", close, true);
    ref.current?.querySelector<HTMLElement>("button")?.focus();
    return () => {
      window.removeEventListener("pointerdown", close, true);
      window.removeEventListener("keydown", close, true);
    };
  }, [open]);

  if (!open || !doc) return null;
  const edges = edgesOf(doc, open.id);
  const remote = linksOf(links, open.wsId, open.id);
  if (!edges.length && !remote.length) return null;
  const total = edges.length + remote.length;
  const close = () => useConnPopover.setState({ open: null });

  return (
    <div
      ref={ref}
      role="dialog"
      aria-label={t("cables.popover", { name: doc.nodes[open.id]?.title ?? "" })}
      className="fixed z-50 min-w-56 max-w-80 p-1 rounded-lg bg-surface border border-line shadow-[var(--orch-shadow)]"
      style={{ left: Math.max(8, Math.min(open.x, window.innerWidth - 328)), top: Math.min(open.y, window.innerHeight - 48 - total * 34) }}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="px-2 pt-1 pb-1.5 text-2xs font-semibold uppercase tracking-wide text-fg-3">{t("cables.connections", { count: total })}</div>
      {edges.map((e) => {
        const other = doc.nodes[e.a === open.id ? e.b : e.a] as CanvasNode | undefined;
        if (!other) return null;
        const Icon = KIND_META[other.kind].icon;
        return (
          <div key={e.id} className="flex items-center gap-1 rounded-md hover:bg-surface-2">
            <button
              type="button"
              className="flex-1 min-w-0 h-8 px-2 flex items-center gap-2 text-sm text-fg text-left rounded-md focus-visible:outline-2 focus-visible:outline-signal"
              title={t("cables.goTo")}
              onClick={() => {
                useCanvas.getState().setSelection(open.wsId, [other.id]);
                focusNode(other.id);
                close();
              }}
            >
              <Icon size={14} className="shrink-0 text-fg-3" aria-hidden />
              <span className="truncate">{other.title}</span>
            </button>
            <button
              type="button"
              aria-label={t("cables.disconnect", { name: other.title })}
              title={t("cables.disconnect", { name: other.title })}
              className="shrink-0 size-7 grid place-items-center rounded-md text-fg-3 hover:text-danger hover:bg-danger-soft focus-visible:outline-2 focus-visible:outline-signal"
              onClick={() => disconnectEdges(open.wsId, [e.id])}
            >
              <X size={14} />
            </button>
          </div>
        );
      })}
      {remote.map(({ link, other }) => {
        const label = linkLabel(other);
        return (
          <div key={link.id} className="flex items-center gap-1 rounded-md hover:bg-surface-2">
            <button
              type="button"
              className="flex-1 min-w-0 h-8 px-2 flex items-center gap-2 text-sm text-fg text-left rounded-md focus-visible:outline-2 focus-visible:outline-signal"
              title={t("cables.goTo")}
              onClick={() => {
                close();
                goToEnd(other);
              }}
            >
              <Globe2 size={14} className="shrink-0 text-signal" aria-hidden />
              <span className="truncate">{label}</span>
            </button>
            <button
              type="button"
              aria-label={t("cables.disconnect", { name: label })}
              title={t("cables.disconnect", { name: label })}
              className="shrink-0 size-7 grid place-items-center rounded-md text-fg-3 hover:text-danger hover:bg-danger-soft focus-visible:outline-2 focus-visible:outline-signal"
              onClick={() => useApp.getState().removeLinks([link.id])}
            >
              <X size={14} />
            </button>
          </div>
        );
      })}
    </div>
  );
}

/** Selo no cabeçalho do nó: quantos cabos ele tem. Clique abre o popover. */
export function CableBadge({ wsId, id }: { wsId: Id; id: Id }) {
  const { t } = useTranslation();
  const local = useCanvas((s) => {
    const d = s.canvases[wsId]?.doc;
    return d ? edgesOf(d, id).length : 0;
  });
  const remote = useApp((s) => linksOf(s.links, wsId, id).length);
  const count = local + remote;
  if (!count) return null;
  return (
    <button
      type="button"
      aria-label={t("cables.connections", { count })}
      title={t("cables.connections", { count })}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => {
        const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
        openConnections(wsId, id, r.left, r.bottom + 6);
      }}
      className="shrink-0 h-6 px-1.5 inline-flex items-center gap-1 rounded-md text-2xs font-semibold text-signal hover:bg-surface-2 tabular-nums"
    >
      <Cable size={12} aria-hidden />
      {count}
    </button>
  );
}

