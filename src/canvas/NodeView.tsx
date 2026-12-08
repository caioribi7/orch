/**
 * Um nó no canvas.
 *
 * Performance: cada NodeView assina SÓ o seu próprio nó no store e é memoizado.
 * Mover um nó re-renderiza só ele; mover a câmera não re-renderiza nenhum.
 */
import { CableBadge } from "./cables/ConnectionsPopover";
import { createContext, memo, useContext, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Crown, Eye, EyeOff, Lock } from "lucide-react";
import type { Id } from "@/core/model";
import { useCanvas } from "@/state/canvasStore";
import { Badge, cx } from "@/design/ui";
import { KIND_META } from "./kinds";
import { TerminalBody } from "@/terminals/TerminalBody";
import { NoteBody, NoteHeaderActions } from "@/notes/NoteBody";
import { FileBody, TextBody } from "./bodies";
import { FileTreeBody } from "@/code/FileTreeBody";
import { RoutineBadge } from "@/features/Routines";
import { ChatBadge } from "@/features/Chat";
import { PortalBody } from "@/features/PortalBody";
import { BinderBody } from "./BinderBody";
import { SquadBody } from "./SquadBody";
import { DrawingView } from "./draw/DrawingView";
import type { CanvasNode } from "@/core/model";
import { setBlur, terminalOrder, useTerminals } from "@/terminals/sessions";
import { toggleLift } from "@/terminals/LiftOverlay";
import { findRole } from "@/terminals/roles";
import type { Handle } from "./ops";
import { HANDLES } from "./handles";

export interface NodeGestures {
  startMove(e: React.PointerEvent, id: Id): void;
  startResize(e: React.PointerEvent, id: Id, handle: Handle): void;
  selectOnly(e: React.PointerEvent, id: Id): void;
  openNodeMenu(e: React.MouseEvent, id: Id): void;
}

export const GesturesContext = createContext<NodeGestures | null>(null);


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

  if (node.kind === "group") return <GroupFrame node={node} selected={selected} color={color} g={g} />;
  if (node.kind === "text") return <TextNodeView node={node} wsId={wsId} selected={selected} g={g} />;
  if (node.kind === "drawing" && node.draw) return <DrawingView node={node} selected={selected} g={g} />;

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
        "orch-node absolute left-0 top-0 flex flex-col rounded-lg bg-node border shadow-sm",
        "focus-visible:outline-offset-4",
        selected ? "border-transparent" : "border-line",
      )}
    >
      {/* Seleção: borda na cor do accent por fora do nó */}
      {selected && (
        <div className="orch-sel pointer-events-none absolute -inset-[5px] rounded-[10px] border-[1.5px] border-dashed border-signal" />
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
          <kbd aria-label={`Alt+${num}`} className="shrink-0 size-5 grid place-items-center rounded-[3px] bg-signal text-on-signal text-2xs font-bold">
            {num}
          </kbd>
        ) : (
          <span className="size-2.5 rounded-[3px] shrink-0" style={{ background: color }} />
        )}
        <span className="font-bold text-sm text-fg truncate">{node.title}</span>
        {node.kind === "binder" && <span className="text-xs text-fg-3 tabular-nums shrink-0">{node.binder?.pages.length ?? 0}</span>}
        {node.kind === "squad" && <span className="text-xs text-fg-3 tabular-nums shrink-0">{node.squad?.members.length ?? 0}</span>}
        {node.term?.lead && <Crown size={13} className="text-attention shrink-0" aria-label="Lead" />}
        {role && (
          <span
            className="shrink-0 text-2xs font-semibold px-1.5 h-5 inline-flex items-center rounded-xs border"
            style={{ color: role.color, borderColor: `color-mix(in srgb, ${role.color} 45%, transparent)` }}
          >
            {role.name}
          </span>
        )}
        <span className="flex-1" />
        <CableBadge wsId={wsId} id={id} />
        {term?.attention && (
          <span role="status" aria-label={t("terminal.attention")} title={t("terminal.attention")} className="size-2.5 rounded-full bg-attention shrink-0 animate-pulse" />
        )}
        {term && !term.attention && (term.state === "running" || term.state === "starting") && (
          <span aria-hidden className="size-2 rounded-full bg-signal/70 shrink-0" />
        )}
        {node.kind === "note" && <NoteHeaderActions node={node} wsId={wsId} />}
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
        {node.kind === "terminal" && <RoutineBadge node={node.id} />}
        {node.kind === "terminal" && <ChatBadge node={node.id} />}
        {node.locked && <Lock size={13} className="text-fg-3 shrink-0" aria-hidden />}
        <Icon size={14} className="text-fg-3 shrink-0" aria-hidden />
      </header>

      {node.kind === "terminal" ? (
        <TerminalBody node={node} wsId={wsId} />
      ) : node.kind === "note" ? (
        <NoteBody node={node} wsId={wsId} />
      ) : node.kind === "file" && node.file ? (
        <FileBody node={node} />
      ) : node.kind === "fileTree" ? (
        <FileTreeBody node={node} wsId={wsId} />
      ) : node.kind === "portal" ? (
        <PortalBody node={node} wsId={wsId} />
      ) : node.kind === "binder" ? (
        <BinderBody node={node} wsId={wsId} color={color} />
      ) : node.kind === "squad" ? (
        <SquadBody node={node} wsId={wsId} color={color} />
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

/**
 * Moldura de grupo. Só o rótulo (acima da moldura) pega clique: o resto "atravessa" para o
 * canvas e para os membros. A moldura se ajusta sozinha em volta dos membros (ops.normalizeGroups).
 */
function GroupFrame({ node, selected, color, g }: { node: CanvasNode; selected: boolean; color: string; g: NodeGestures }) {
  const { t } = useTranslation();
  const count = node.group?.members.length ?? 0;
  return (
    <div
      data-node={node.id}
      data-group
      role="group"
      aria-label={`${t("canvas.kinds.group")}: ${node.title}`}
      aria-selected={selected}
      style={{
        transform: `translate(${node.x}px, ${node.y}px)`,
        width: node.w,
        height: node.h,
        borderColor: selected ? "var(--orch-signal)" : `color-mix(in srgb, ${color} 70%, transparent)`,
        background: `color-mix(in srgb, ${color} 6%, transparent)`,
      }}
      className={cx("absolute left-0 top-0 rounded-xl border-2 pointer-events-none", selected ? "border-solid" : "border-dashed")}
    >
      <header
        tabIndex={0}
        onPointerDown={(e) => e.button === 0 && g.startMove(e, node.id)}
        onContextMenu={(e) => g.openNodeMenu(e, node.id)}
        className={cx(
          "pointer-events-auto absolute -top-9 left-0 h-7 max-w-full px-2.5 rounded-md inline-flex items-center gap-1.5 text-xs font-bold select-none",
          node.locked ? "cursor-default" : "cursor-grab active:cursor-grabbing",
        )}
        style={{ background: `color-mix(in srgb, ${color} 20%, var(--orch-bg))`, color: `color-mix(in srgb, ${color} 75%, var(--orch-fg))` }}
      >
        <span className="truncate">{node.title}</span>
        <span className="font-medium opacity-70 tabular-nums">{count}</span>
        {node.locked && <Lock size={11} aria-hidden />}
      </header>
    </div>
  );
}

/** Texto livre: sem cartão; arrasta pelo próprio texto; dois cliques rápidos editam. */
function TextNodeView({ node, wsId, selected, g }: { node: CanvasNode; wsId: Id; selected: boolean; g: NodeGestures }) {
  const { t } = useTranslation();
  const [editing, setEditing] = useState(false);
  const lastDown = useRef(0);
  return (
    <div
      data-node={node.id}
      role="group"
      aria-label={`${t("canvas.kinds.text")}: ${node.text?.content || node.title}`}
      aria-selected={selected}
      tabIndex={0}
      onContextMenu={(e) => g.openNodeMenu(e, node.id)}
      onKeyDown={(e) => {
        if (e.key === "Enter" && !editing && e.target === e.currentTarget) {
          e.preventDefault();
          setEditing(true);
        }
      }}
      onPointerDown={(e) => {
        if (e.button !== 0 || editing) return;
        const now = Date.now();
        if (now - lastDown.current < 350) {
          e.stopPropagation();
          setEditing(true);
          return;
        }
        lastDown.current = now;
        g.startMove(e, node.id);
      }}
      style={{ transform: `translate(${node.x}px, ${node.y}px)`, width: node.w, height: node.h }}
      className={cx(
        "absolute left-0 top-0 rounded-md focus-visible:outline-offset-4",
        editing ? "cursor-text" : node.locked ? "cursor-default" : "cursor-grab",
        !selected && "hover:outline hover:outline-1 hover:outline-dashed hover:outline-line",
      )}
    >
      {selected && <div className="pointer-events-none absolute -inset-[5px] rounded-[8px] border-[1.5px] border-dashed border-signal" />}
      <TextBody node={node} wsId={wsId} selected={selected} editing={editing} setEditing={setEditing} />
      {selected && !node.locked && !editing && (
        <div
          onPointerDown={(e) => {
            if (e.button === 0) g.startResize(e, node.id, "se");
          }}
          style={{ cursor: "nwse-resize" }}
          className="absolute z-10 bottom-[-5px] right-[-5px] size-3 rounded-[3px] bg-surface border-[1.5px] border-signal"
        />
      )}
    </div>
  );
}

/**
 * Camada de nós: re-renderiza só quando a LISTA (ordem) muda, não quando um nó se move.
 * Grupos vão sempre para trás dos outros nós.
 */
export const NodeLayer = memo(function NodeLayer({ wsId }: { wsId: Id }) {
  const order = useCanvas((s) => s.canvases[wsId]?.doc.order);
  const groupKey = useCanvas((s) => {
    const d = s.canvases[wsId]?.doc;
    return d ? d.order.filter((id) => d.nodes[id]?.kind === "group").join("|") : "";
  });
  const groups = groupKey ? groupKey.split("|") : [];
  const sorted = order ? [...groups, ...order.filter((id) => !groups.includes(id))] : [];
  return <>{sorted.map((id) => <NodeView key={id} wsId={wsId} id={id} />)}</>;
});
