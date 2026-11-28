/**
 * Corpo da Squad: lista de membros à esquerda (tipo chat) e o terminal ativo à direita.
 * - o Lead fica fixado no topo como tile grande;
 * - clique troca o membro; 1–9 com a lista em foco pula por número; setas sobem/descem;
 * - arrastar reordena; arrastar para fora da squad devolve o terminal ao canvas;
 * - a borda da lista redimensiona; estreita, ela vira uma coluna de avatares.
 * Todos os membros ficam montados (só o ativo visível): processos e xterm continuam vivos.
 */
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import { Crown, LogOut, PencilLine, Plus, Search, SquareTerminal, Trash2, UsersRound } from "lucide-react";
import type { CanvasNode, Id } from "@/core/model";
import { useCanvas } from "@/state/canvasStore";
import { cx, openMenu, type MenuItem } from "@/design/ui";
import { TerminalBody } from "@/terminals/TerminalBody";
import { presetById } from "@/terminals/presets";
import { findRole } from "@/terminals/roles";
import { terminalMenuItems } from "@/terminals/menu";
import { useTerminals } from "@/terminals/sessions";
import * as ctl from "./controller";
import * as ops from "./ops";
import { applyDefaults } from "./defaults";
import { addSquadMembers, moveSquadMember, releaseSquadMember, setListWidth, setSquadActive, useActivity } from "./squadActions";

const NARROW = 120;

/** Relógio que avança a cada 30 s (para o "há 3 min" da lista). */
function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(t);
  }, []);
  return now;
}

interface Drag {
  id: Id;
  x: number;
  y: number;
  moved: boolean;
  out: boolean;
  index: number;
}

function timeAgo(now: number, at: number, t: TFunction): string {
  const s = Math.max(0, Math.round((now - at) / 1000));
  if (s < 60) return t("squad.now");
  if (s < 3600) return t("squad.minutes", { n: Math.floor(s / 60) });
  return new Date(at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export function SquadBody({ node, wsId, color }: { node: CanvasNode; wsId: Id; color: string }) {
  const { t } = useTranslation();
  const nodes = useCanvas((s) => s.canvases[wsId]?.doc.nodes);
  const members = node.squad?.members ?? [];
  const active = node.squad?.active ?? members[0];
  const width = Math.max(56, Math.min(node.w - 240, node.squad?.listWidth ?? 230));
  const narrow = width < NARROW;
  const [filter, setFilter] = useState("");
  const dragRef = useRef<Drag | null>(null);
  const [drag, setDragState] = useState<Drag | null>(null);
  const setDrag = (d: Drag | null) => {
    dragRef.current = d;
    setDragState(d);
  };
  const listRef = useRef<HTMLDivElement>(null);
  const resize = useRef<{ x: number; w: number } | null>(null);

  const list = members.map((id) => nodes?.[id]).filter((n): n is CanvasNode => !!n);
  const leads = list.filter((n) => n.term?.lead);
  const rest = list.filter((n) => !n.term?.lead);
  const q = filter.trim().toLocaleLowerCase();
  const shown = q ? rest.filter((n) => n.title.toLocaleLowerCase().includes(q) || findRole(n.term?.roleId)?.name.toLocaleLowerCase().includes(q)) : rest;
  const display = [...leads, ...shown];

  const indexAt = (clientY: number) => {
    const rows = Array.from(listRef.current?.querySelectorAll<HTMLElement>("[data-member]") ?? []);
    return rows.filter((el) => {
      const r = el.getBoundingClientRect();
      return r.top + r.height / 2 < clientY && el.dataset.member !== dragRef.current?.id;
    }).length;
  };

  const select = (id: Id) => setSquadActive(wsId, node.id, id, true);

  const memberMenu = (e: React.MouseEvent, m: CanvasNode) => {
    e.preventDefault();
    e.stopPropagation();
    const doc = useCanvas.getState().canvases[wsId]?.doc;
    const others = doc ? doc.order.map((id) => doc.nodes[id]!).filter((n) => n.kind === "squad" && n.id !== node.id) : [];
    const items: MenuItem[] = [
      ...terminalMenuItems(wsId, m),
      { label: t("common.rename"), icon: <PencilLine size={14} />, onSelect: () => void ctl.renameNode(m.id) },
      { label: t("squad.takeOut"), icon: <LogOut size={14} />, onSelect: () => releaseSquadMember(wsId, node.id, m.id, { x: node.x + node.w + 40, y: node.y }) },
      ...others.map<MenuItem>((s) => ({ label: t("squad.moveTo", { name: s.title }), icon: <UsersRound size={14} />, onSelect: () => addSquadMembers(wsId, s.id, [m.id]) })),
      { type: "separator" },
      {
        label: t("common.delete"),
        icon: <Trash2 size={14} />,
        danger: true,
        onSelect: () => {
          const c = useCanvas.getState().canvases[wsId];
          if (c) useCanvas.getState().commit(wsId, ops.removeNodes(c.doc, [m.id]));
        },
      },
    ];
    openMenu({ x: e.clientX, y: e.clientY, items });
  };

  const addMenu = (e: React.MouseEvent) => {
    const doc = useCanvas.getState().canvases[wsId]?.doc;
    if (!doc) return;
    const loose = doc.order.map((id) => doc.nodes[id]!).filter((n) => n.kind === "terminal");
    const r = e.currentTarget.getBoundingClientRect();
    openMenu({
      x: r.left,
      y: r.bottom + 4,
      items: [
        {
          label: t("squad.newMember"),
          icon: <Plus size={14} />,
          onSelect: () => {
            const c = useCanvas.getState().canvases[wsId];
            if (!c) return;
            const term = applyDefaults(ops.makeNode("terminal", { x: node.x, y: node.y }, ctl.defaultTitle("terminal", c.doc)));
            useCanvas.getState().commit(wsId, ops.addNode(c.doc, term));
            addSquadMembers(wsId, node.id, [term.id]);
          },
        },
        ...(loose.length ? [{ type: "label", label: t("squad.addExisting") } as MenuItem] : []),
        ...loose.map<MenuItem>((n) => ({ label: n.title, icon: <SquareTerminal size={14} />, onSelect: () => addSquadMembers(wsId, node.id, [n.id]) })),
      ],
    });
  };

  const rowHandlers = (m: CanvasNode) => ({
    "data-member": m.id,
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
      if (e.button !== 0) return;
      e.stopPropagation();
      e.currentTarget.setPointerCapture(e.pointerId);
      setDrag({ id: m.id, x: e.clientX, y: e.clientY, moved: false, out: false, index: display.indexOf(m) });
    },
    onPointerMove: (e: React.PointerEvent<HTMLElement>) => {
      const d = dragRef.current;
      if (!d || d.id !== m.id) return;
      const moved = d.moved || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 5;
      if (!moved) return;
      const card = (e.currentTarget.closest("[data-node]") as HTMLElement | null)?.getBoundingClientRect();
      const out = !!card && (e.clientX < card.left - 8 || e.clientX > card.right + 8 || e.clientY < card.top - 8 || e.clientY > card.bottom + 8);
      setDrag({ ...d, moved, out, index: indexAt(e.clientY) });
    },
    onPointerUp: (e: React.PointerEvent<HTMLElement>) => {
      const d = dragRef.current;
      setDrag(null);
      if (!d || d.id !== m.id) return;
      if (!d.moved) return select(m.id);
      if (d.out) {
        const w = ctl.clientToWorld(e.clientX, e.clientY);
        if (w) releaseSquadMember(wsId, node.id, m.id, { x: w.x - 40, y: w.y - 16 });
      } else {
        // Índice da lista exibida → índice em `members`.
        const target = display.filter((x) => x.id !== m.id)[d.index];
        moveSquadMember(wsId, node.id, m.id, target ? members.filter((x) => x !== m.id).indexOf(target.id) : members.length);
      }
    },
    onPointerCancel: () => setDrag(null),
    onContextMenu: (e: React.MouseEvent) => memberMenu(e, m),
  });

  return (
    <div className="flex-1 min-h-0 flex" onPointerDown={(e) => e.stopPropagation()}>
      <div
        ref={listRef}
        role="listbox"
        aria-label={t("squad.members")}
        aria-activedescendant={active ? `sq-${active}` : undefined}
        tabIndex={0}
        style={{ width }}
        className={cx("shrink-0 flex flex-col min-h-0 border-r border-line-soft", drag?.out && "opacity-60")}
        onKeyDown={(e) => {
          if (e.target !== e.currentTarget) return;
          const n = Number(e.key);
          if (n >= 1 && n <= 9 && display[n - 1]) {
            e.preventDefault();
            select(display[n - 1]!.id);
          } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            const i = display.findIndex((x) => x.id === active);
            const next = display[(i + (e.key === "ArrowDown" ? 1 : -1) + display.length) % display.length];
            if (next) setSquadActive(wsId, node.id, next.id);
          } else if (e.key === "Enter" && active) select(active);
        }}
      >
        {!narrow && rest.length > 4 && (
          <label className="m-2 mb-1 flex items-center gap-1.5 h-7 px-2 rounded-md bg-bg border border-line text-fg-3 focus-within:border-signal">
            <Search size={12} aria-hidden />
            <input
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              onKeyDown={(e) => e.stopPropagation()}
              placeholder={t("squad.filter")}
              aria-label={t("squad.filter")}
              className="flex-1 min-w-0 bg-transparent text-xs text-fg outline-none"
            />
          </label>
        )}
        <div className="flex-1 min-h-0 overflow-y-auto p-1.5 flex flex-col gap-1" data-scrollable>
          {display.map((m, i) => (
            <MemberRow
              key={m.id}
              m={m}
              index={i}
              lead={!!m.term?.lead}
              active={m.id === active}
              narrow={narrow}
              dropBefore={!!drag?.moved && !drag.out && drag.index === i && drag.id !== m.id}
              dragging={drag?.id === m.id && !!drag.moved}
              handlers={rowHandlers(m)}
            />
          ))}
          <button
            type="button"
            onClick={addMenu}
            aria-label={t("squad.add")}
            title={t("squad.add")}
            className={cx("h-8 shrink-0 flex items-center gap-1.5 rounded-md text-xs text-fg-3 hover:text-fg hover:bg-surface-2", narrow ? "justify-center" : "px-2")}
          >
            <Plus size={14} /> {!narrow && t("squad.add")}
          </button>
        </div>
        {drag?.out && <div className="px-2 py-1 text-2xs text-accent bg-accent-soft">{t("squad.dropOutside")}</div>}
      </div>

      {/* Borda da lista: arrastar redimensiona. */}
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label={t("squad.resizeList")}
        className="w-1.5 -ml-1 shrink-0 cursor-col-resize hover:bg-signal/40 z-10"
        onPointerDown={(e) => {
          e.stopPropagation();
          e.currentTarget.setPointerCapture(e.pointerId);
          resize.current = { x: e.clientX, w: width };
        }}
        onPointerMove={(e) => {
          const r = resize.current;
          if (!r) return;
          const z = useCanvas.getState().canvases[wsId]?.camera.zoom ?? 1;
          setListWidth(wsId, node.id, Math.max(56, r.w + (e.clientX - r.x) / z), false);
        }}
        onPointerUp={(e) => {
          const r = resize.current;
          resize.current = null;
          if (!r) return;
          const z = useCanvas.getState().canvases[wsId]?.camera.zoom ?? 1;
          const w = r.w + (e.clientX - r.x) / z;
          // Encaixa: perto do mínimo vira coluna de avatares.
          setListWidth(wsId, node.id, w < NARROW ? 56 : w, true);
        }}
      />

      <div className="relative flex-1 min-w-0 flex flex-col">
        {list.map((m) => (
          <div
            key={m.id}
            className={cx("absolute inset-0 flex flex-col", m.id !== active && "invisible pointer-events-none")}
            aria-hidden={m.id !== active}
          >
            <TerminalBody node={m} wsId={wsId} />
          </div>
        ))}
        {!list.length && (
          <div className="flex-1 grid place-items-center text-fg-3 text-sm">
            <UsersRound size={24} style={{ color }} aria-hidden />
          </div>
        )}
      </div>
    </div>
  );
}

function MemberRow({
  m,
  index,
  lead,
  active,
  narrow,
  dropBefore,
  dragging,
  handlers,
}: {
  m: CanvasNode;
  index: number;
  lead: boolean;
  active: boolean;
  narrow: boolean;
  dropBefore: boolean;
  dragging: boolean;
  handlers: Record<string, unknown>;
}) {
  const { t } = useTranslation();
  const st = useTerminals((s) => s.status[m.id]);
  const last = useActivity((s) => s.last[m.id]);
  const now = useNow();
  const role = findRole(m.term?.roleId);
  const p = m.term ? presetById(m.term.preset) : null;
  const Icon = p?.icon ?? SquareTerminal;
  const tint = role?.color ?? m.color ?? p?.color ?? "var(--orch-accent)";
  const working = !!st && !st.attention && (st.state === "running" || st.state === "starting");
  const stateLabel = st?.attention ? t("terminal.attention") : working ? t("squad.working") : st?.state === "exited" ? t("squad.exited") : t("squad.idle");
  const big = lead && !narrow;

  return (
    <div
      id={`sq-${m.id}`}
      role="option"
      aria-selected={active}
      aria-label={`${index + 1}. ${m.title}${role ? ` (${role.name})` : ""}, ${stateLabel}`}
      title={narrow ? `${index + 1}. ${m.title}` : undefined}
      {...handlers}
      style={{ boxShadow: dropBefore ? "inset 0 2px 0 var(--orch-accent)" : undefined, ...(active ? { borderColor: tint } : {}) }}
      className={cx(
        "relative shrink-0 flex items-center gap-2 rounded-md border select-none cursor-pointer",
        active ? "bg-surface-2" : "border-transparent hover:bg-surface-2/60",
        big ? "p-2.5 flex-col items-start" : narrow ? "p-1 justify-center" : "p-1.5",
        dragging && "opacity-50",
      )}
    >
      <div className="flex items-center gap-2 w-full min-w-0">
        <span className="relative shrink-0 grid place-items-center rounded-full" style={{ width: big ? 34 : 28, height: big ? 34 : 28, background: `color-mix(in srgb, ${tint} 18%, transparent)`, color: tint }}>
          <Icon size={big ? 17 : 14} aria-hidden />
          <span
            aria-hidden
            className={cx(
              "absolute -bottom-0.5 -right-0.5 size-2.5 rounded-full border-2 border-node",
              st?.attention ? "bg-attention animate-pulse" : working ? "bg-signal" : "bg-fg-3/50",
            )}
          />
          {narrow && index < 9 && <span className="absolute -top-1 -left-1 text-[9px] font-bold text-fg-3">{index + 1}</span>}
        </span>
        {!narrow && (
          <span className="flex-1 min-w-0 flex flex-col">
            <span className="flex items-center gap-1 min-w-0">
              {index < 9 && <span className="text-2xs text-fg-3 tabular-nums shrink-0">{index + 1}</span>}
              {lead && <Crown size={11} className="text-attention shrink-0" aria-label="Lead" />}
              <span className={cx("truncate text-xs", active ? "font-semibold text-fg" : "text-fg-2")}>{m.title}</span>
              {last && <span className="ml-auto text-[10px] text-fg-3 shrink-0 tabular-nums">{timeAgo(Math.max(now, last.at), last.at, t)}</span>}
            </span>
            <span className="truncate text-[10px] text-fg-3">{last?.text ?? (role ? role.name : stateLabel)}</span>
          </span>
        )}
      </div>
      {big && role && (
        <span className="text-2xs font-semibold px-1.5 h-5 inline-flex items-center rounded-full border" style={{ color: role.color, borderColor: `color-mix(in srgb, ${role.color} 45%, transparent)` }}>
          {role.name}
        </span>
      )}
    </div>
  );
}
