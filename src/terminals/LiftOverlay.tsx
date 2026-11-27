/**
 * Lift: o terminal sai do canvas e vira um painel centralizado em 100% de escala.
 * É o modo certo para trabalhar dentro do terminal (texto nítido, seleção precisa).
 * Duplo clique no header do nó eleva; duplo clique aqui (ou o X) devolve.
 * Arrastar o cabeçalho até a borda esquerda/direita prende o terminal no Dock.
 * Ctrl+Tab / Ctrl+Shift+Tab trocam o terminal elevado.
 */
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ChevronLeft, ChevronRight, Minimize2, PanelLeft, PanelRight } from "lucide-react";
import type { Id } from "@/core/model";
import { useApp } from "@/state/appStore";
import { useCanvas } from "@/state/canvasStore";
import * as ctl from "@/canvas/controller";
import { IconButton, cx } from "@/design/ui";
import { shortcutLabel } from "@/core/shortcuts";
import { TerminalSurface } from "./TerminalBody";
import { dockTerminal, focusTerminal, terminalOrder, useTerminals } from "./sessions";

export const toggleLift = (id: string) =>
  useTerminals.setState((s) => ({ lifted: s.lifted === id ? null : id, docked: s.docked?.id === id ? null : s.docked }));

/** Troca o terminal elevado pelo próximo/anterior do workspace. */
export function cycleLift(dir: 1 | -1) {
  const wsId = useApp.getState().activeWorkspaceId;
  const cur = useTerminals.getState().lifted;
  if (!wsId || !cur) return;
  const order = terminalOrder(wsId).filter((id) => useTerminals.getState().docked?.id !== id);
  if (order.length < 2) return;
  const i = order.indexOf(cur);
  const next = order[(i + dir + order.length) % order.length]!;
  useTerminals.setState({ lifted: next });
  useCanvas.getState().setSelection(wsId, [next]);
}

/** Vai para o N-ésimo terminal do workspace (Alt+N). No Lift, troca o elevado. */
export function jumpToTerminal(n: number) {
  const wsId = useApp.getState().activeWorkspaceId;
  if (!wsId) return;
  const id = terminalOrder(wsId)[n];
  if (!id) return;
  useCanvas.getState().setSelection(wsId, [id]);
  const st = useTerminals.getState();
  if (st.docked?.id === id) {
    focusTerminal(id);
    return;
  }
  if (st.lifted) useTerminals.setState({ lifted: id });
  else ctl.focusNode(id);
  requestAnimationFrame(() => focusTerminal(id));
}

const EDGE = 80;

export function LiftOverlay() {
  const { t } = useTranslation();
  const lifted = useTerminals((s) => s.lifted);
  const wsId = useApp((s) => s.activeWorkspaceId);
  const node = useCanvas((s) => (lifted && wsId ? s.canvases[wsId]?.doc.nodes[lifted] : undefined));
  const [drag, setDrag] = useState<{ dx: number; dy: number; edge: "left" | "right" | null } | null>(null);
  if (!lifted || !wsId || !node?.term) return null;
  const close = () => useTerminals.setState({ lifted: null });

  const startDrag = (e: React.PointerEvent) => {
    if (e.button !== 0 || (e.target as HTMLElement).closest("button")) return;
    const sx = e.clientX;
    const sy = e.clientY;
    const el = e.currentTarget as HTMLElement;
    el.setPointerCapture(e.pointerId);
    let edge: "left" | "right" | null = null;
    const move = (ev: PointerEvent) => {
      edge = ev.clientX < EDGE ? "left" : ev.clientX > window.innerWidth - EDGE ? "right" : null;
      setDrag({ dx: ev.clientX - sx, dy: ev.clientY - sy, edge });
    };
    const up = () => {
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      setDrag(null);
      if (edge) dockTerminal(node.id, edge);
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
  };

  return (
    <div className="fixed inset-0 z-40 grid place-items-center bg-[color-mix(in_srgb,var(--orch-bg)_70%,transparent)] backdrop-blur-sm" onPointerDown={(e) => e.target === e.currentTarget && close()}>
      {drag?.edge && (
        <div
          aria-hidden
          className={cx("fixed top-0 bottom-0 w-[440px] border-2 border-dashed border-signal bg-[color-mix(in_srgb,var(--orch-signal)_10%,transparent)]", drag.edge === "left" ? "left-0" : "right-0")}
        />
      )}
      <section
        role="region"
        aria-label={node.title}
        style={drag ? { transform: `translate(${drag.dx}px, ${drag.dy}px)` } : undefined}
        className="w-[min(1200px,88vw)] h-[84vh] flex flex-col rounded-xl bg-node border border-line shadow-lg overflow-hidden"
      >
        <header onDoubleClick={close} onPointerDown={startDrag} className="h-11 shrink-0 flex items-center gap-1 px-4 border-b border-line-soft select-none cursor-grab active:cursor-grabbing">
          <span className="size-2.5 rounded-[3px] mr-1.5" style={{ background: node.color ?? "var(--orch-accent)" }} />
          <span className="font-bold text-sm truncate flex-1">{node.title}</span>
          <IconButton size="sm" label={t("terminal.liftPrev")} shortcut={shortcutLabel("terminal.liftPrev")} onClick={() => cycleLift(-1)}>
            <ChevronLeft size={15} />
          </IconButton>
          <IconButton size="sm" label={t("terminal.liftNext")} shortcut={shortcutLabel("terminal.liftNext")} onClick={() => cycleLift(1)}>
            <ChevronRight size={15} />
          </IconButton>
          <span aria-hidden className="w-px h-5 bg-line mx-1" />
          <IconButton size="sm" label={t("terminal.dock.left")} onClick={() => dockTerminal(node.id, "left")}>
            <PanelLeft size={15} />
          </IconButton>
          <IconButton size="sm" label={t("terminal.dock.right")} onClick={() => dockTerminal(node.id, "right")}>
            <PanelRight size={15} />
          </IconButton>
          <IconButton size="sm" label={t("terminal.unlift")} onClick={close} tooltipSide="left">
            <Minimize2 size={15} />
          </IconButton>
        </header>
        <TerminalSurface key={node.id} id={node.id} wsId={wsId} node={node} autoFocus />
      </section>
    </div>
  );
}

/** Painel lateral com um terminal preso (Dock). Fica ao lado do canvas, redimensionável. */
export function DockPanel({ side }: { side: "left" | "right" }) {
  const { t } = useTranslation();
  const docked = useTerminals((s) => s.docked);
  const wsId = useApp((s) => s.activeWorkspaceId);
  const node = useCanvas((s) => (docked && wsId ? s.canvases[wsId]?.doc.nodes[docked.id] : undefined));
  const [width, setWidth] = useState(460);
  if (!docked || docked.side !== side || !wsId || !node?.term) return null;
  const id: Id = node.id;

  const startResize = (e: React.PointerEvent) => {
    const el = e.currentTarget as HTMLElement;
    el.setPointerCapture(e.pointerId);
    const sx = e.clientX;
    const sw = width;
    const move = (ev: PointerEvent) => {
      const d = side === "left" ? ev.clientX - sx : sx - ev.clientX;
      setWidth(Math.min(Math.max(280, sw + d), window.innerWidth * 0.7));
    };
    const up = () => {
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
  };

  return (
    <aside
      aria-label={`${t("terminal.dock.label")}: ${node.title}`}
      style={{ width }}
      className={cx("relative shrink-0 flex flex-col bg-node", side === "left" ? "border-r order-first" : "border-l order-last", "border-line")}
    >
      <header className="h-10 shrink-0 flex items-center gap-1 px-3 border-b border-line-soft select-none">
        <span className="size-2.5 rounded-[3px] mr-1.5" style={{ background: node.color ?? "var(--orch-accent)" }} />
        <span className="font-bold text-sm truncate flex-1">{node.title}</span>
        <IconButton size="sm" label={side === "left" ? t("terminal.dock.right") : t("terminal.dock.left")} onClick={() => dockTerminal(id, side === "left" ? "right" : "left")}>
          {side === "left" ? <PanelRight size={15} /> : <PanelLeft size={15} />}
        </IconButton>
        <IconButton size="sm" label={t("terminal.dock.undock")} onClick={() => dockTerminal(id, null)} tooltipSide="left">
          <Minimize2 size={15} />
        </IconButton>
      </header>
      <TerminalSurface key={id} id={id} wsId={wsId} node={node} autoFocus />
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label={t("terminal.dock.resize")}
        onPointerDown={startResize}
        className={cx("absolute top-0 bottom-0 w-1.5 cursor-ew-resize hover:bg-signal/40", side === "left" ? "-right-1" : "-left-1")}
      />
    </aside>
  );
}
