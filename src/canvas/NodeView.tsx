/**
 * Um nó no canvas.
 *
 * Performance: cada NodeView assina SÓ o seu próprio nó no store e é memoizado.
 * Mover um nó re-renderiza só ele; mover a câmera não re-renderiza nenhum.
 */
import { createContext, memo, useContext } from "react";
import { useTranslation } from "react-i18next";
import { Eye, EyeOff, Lock } from "lucide-react";
import type { Id } from "@/core/model";
import { useCanvas } from "@/state/canvasStore";
import { Badge, cx } from "@/design/ui";
import { KIND_META } from "./kinds";
import { TerminalBody } from "@/terminals/TerminalBody";
import { setBlur, terminalOrder, useTerminals } from "@/terminals/sessions";
import { toggleLift } from "@/terminals/LiftOverlay";
import { findRole } from "@/terminals/roles";
import type { Handle } from "./ops";

export interface NodeGestures {
  startMove(e: React.PointerEvent, id: Id): void;
  startResize(e: React.PointerEvent, id: Id, handle: Handle): void;
  selectOnly(e: React.PointerEvent, id: Id): void;
  openNodeMenu(e: React.MouseEvent, id: Id): void;
}

export const GesturesContext = createContext<NodeGestures | null>(null);

const HANDLES: { h: Handle; cls: string; cursor: string }[] = [
  { h: "n", cls: "top-[-4px] left-3 right-3 h-2", cursor: "ns-resize" },
  { h: "s", cls: "bottom-[-4px] left-3 right-3 h-2", cursor: "ns-resize" },
  { h: "w", cls: "left-[-4px] top-3 bottom-3 w-2", cursor: "ew-resize" },
  { h: "e", cls: "right-[-4px] top-3 bottom-3 w-2", cursor: "ew-resize" },
  { h: "nw", cls: "top-[-5px] left-[-5px] size-3", cursor: "nwse-resize" },
  { h: "se", cls: "bottom-[-5px] right-[-5px] size-3", cursor: "nwse-resize" },
  { h: "ne", cls: "top-[-5px] right-[-5px] size-3", cursor: "nesw-resize" },
  { h: "sw", cls: "bottom-[-5px] left-[-5px] size-3", cursor: "nesw-resize" },
];

export const NodeView = memo(function NodeView({ wsId, id }: { wsId: Id; id: Id }) {
  const node = useCanvas((s) => s.canvases[wsId]?.doc.nodes[id]);
  const selected = useCanvas((s) => s.canvases[wsId]?.selection.includes(id) ?? false);
  const g = useContext(GesturesContext)!;
  const { t } = useTranslation();
  const term = useTerminals((s) => s.status[id]);
  const showNumbers = useTerminals((s) => s.showNumbers);
  if (!node) return null;
  const num = showNumbers && node.kind === "terminal" ? terminalOrder(wsId).indexOf(id) + 1 : 0;
  const role = node.kind === "terminal" ? findRole(node.term?.roleId) : null;

  const meta = KIND_META[node.kind];
  const Icon = meta.icon;
  const color = node.color ?? meta.color;

  return (
    <div
      data-node={id}
      role="group"
      aria-label={`${t(`canvas.kinds.${node.kind}`)}: ${node.title}`}
      aria-selected={selected}
      tabIndex={0}
      onContextMenu={(e) => g.openNodeMenu(e, id)}
      onPointerDown={(e) => e.button === 0 && g.selectOnly(e, id)}
      style={{ transform: `translate(${node.x}px, ${node.y}px)`, width: node.w, height: node.h }}
      className={cx(
        "absolute left-0 top-0 flex flex-col rounded-lg bg-node border shadow-sm",
        "focus-visible:outline-offset-4",
        selected ? "border-transparent" : "border-line",
      )}
    >
      {/* Seleção: borda tracejada ciano por fora do nó */}
      {selected && (
        <div className="pointer-events-none absolute -inset-[5px] rounded-[18px] border-[1.5px] border-dashed border-signal" />
      )}

      <header
        onPointerDown={(e) => e.button === 0 && g.startMove(e, id)}
        onDoubleClick={() => node.kind === "terminal" && node.term && toggleLift(id)}
        className={cx(
          "h-10 shrink-0 flex items-center gap-2.5 px-3.5 border-b border-line-soft rounded-t-lg",
          node.locked ? "cursor-default" : "cursor-grab active:cursor-grabbing",
        )}
      >
        {num > 0 && num <= 9 ? (
          <kbd aria-label={`Alt+${num}`} className="shrink-0 size-5 grid place-items-center rounded-[5px] bg-signal text-bg text-2xs font-bold">
            {num}
          </kbd>
        ) : (
          <span className="size-2.5 rounded-[3px] shrink-0" style={{ background: color }} />
        )}
        <span className="font-bold text-sm text-fg truncate">{node.title}</span>
        {role && (
          <span
            className="shrink-0 text-2xs font-semibold px-1.5 h-5 inline-flex items-center rounded-full border"
            style={{ color: role.color, borderColor: `color-mix(in srgb, ${role.color} 45%, transparent)` }}
          >
            {role.name}
          </span>
        )}
        <span className="flex-1" />
        {term?.attention && (
          <span role="status" aria-label={t("terminal.attention")} title={t("terminal.attention")} className="size-2.5 rounded-full bg-attention shrink-0 animate-pulse" />
        )}
        {term && !term.attention && (term.state === "running" || term.state === "starting") && (
          <span aria-hidden className="size-2 rounded-full bg-signal/70 shrink-0" />
        )}
        {node.term && (
          <button
            type="button"
            aria-label={t(node.term.blur ? "terminal.blur.show" : "terminal.blur.hide")}
            title={t(node.term.blur ? "terminal.blur.show" : "terminal.blur.hide")}
            aria-pressed={!!node.term.blur}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={() => setBlur(wsId, id, !node.term?.blur)}
            className="shrink-0 size-6 grid place-items-center rounded-md text-fg-3 hover:text-fg hover:bg-surface-2"
          >
            {node.term.blur ? <EyeOff size={13} /> : <Eye size={13} />}
          </button>
        )}
        {node.locked && <Lock size={13} className="text-fg-3 shrink-0" aria-hidden />}
        <Icon size={14} className="text-fg-3 shrink-0" aria-hidden />
      </header>

      {node.kind === "terminal" ? (
        <TerminalBody node={node} wsId={wsId} />
      ) : (
        <div className="flex-1 min-h-0 overflow-hidden flex flex-col items-center justify-center gap-3 p-4 text-center">
          <Icon size={28} style={{ color }} aria-hidden />
          <p className="text-sm text-fg-2 max-w-72">{t(`canvas.placeholder.${node.kind}`)}</p>
          <Badge>{t("app.comingInStep", { step: meta.step })}</Badge>
        </div>
      )}

      {selected &&
        !node.locked &&
        HANDLES.map(({ h, cls, cursor }) => (
          <div
            key={h}
            onPointerDown={(e) => e.button === 0 && g.startResize(e, id, h)}
            style={{ cursor }}
            className={cx("absolute z-10", cls, h.length === 2 && "rounded-[3px] bg-surface border-[1.5px] border-signal")}
          />
        ))}
    </div>
  );
});

/** Camada de nós: re-renderiza só quando a LISTA (ordem) muda, não quando um nó se move. */
export const NodeLayer = memo(function NodeLayer({ wsId }: { wsId: Id }) {
  const order = useCanvas((s) => s.canvases[wsId]?.doc.order);
  return <>{order?.map((id) => <NodeView key={id} wsId={wsId} id={id} />)}</>;
});
