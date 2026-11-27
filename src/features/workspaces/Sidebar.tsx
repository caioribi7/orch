/**
 * Barra lateral: workspaces do Hub ativo + barra de Hubs embaixo.
 * - Clique abre o workspace; botão direito (ou o botão "…") abre o menu.
 * - Arrastar e soltar reordena (workspaces e Hubs; o primeiro Hub fica fixo). Feito com pointer
 *   events, não com drag-and-drop HTML5: no Windows o "soltar arquivos" nativo desliga o HTML5.
 * - Modo recolhido (Mod+B) mostra só os ícones.
 */
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Copy, FolderInput, Moon, MoreHorizontal, PanelLeftClose, PanelLeftOpen, Pencil, Plus, Trash2 } from "lucide-react";
import type { Hub, Id, Workspace } from "@/core/model";
import i18n from "@/core/i18n";
import { useApp } from "@/state/appStore";
import { useCanvas } from "@/state/canvasStore";
import { copyCanvas, deleteCanvasFiles } from "@/state/persist";
import { shortcutLabel } from "@/core/shortcuts";
import { IconButton, type MenuItem, Tooltip, confirmDialog, cx, openMenu, toast } from "@/design/ui";
import { WorkspaceIcon } from "./WorkspaceIcon";
import { hibernateWorkspace, loadedCount, useTerminals } from "@/terminals/sessions";

/** Ponto no ícone do Hub quando algum workspace dele tem terminal pedindo atenção. */
function HubAttentionDot({ hubId }: { hubId: Id }) {
  const wsIds = useApp((s) => s.workspaces.filter((w) => w.hubId === hubId).map((w) => w.id).join("|"));
  const on = useTerminals((s) => Object.values(s.status).some((v) => v.attention && wsIds.split("|").includes(v.wsId)));
  return on ? <span aria-hidden className="absolute -top-0.5 -right-0.5 size-2 rounded-full bg-attention ring-2 ring-bg animate-pulse" /> : null;
}

/** Quantos terminais do workspace estão carregados (processo vivo). */
function LoadedCount({ wsId }: { wsId: Id }) {
  const { t } = useTranslation();
  const n = useTerminals((s) => loadedCount(s.status, wsId));
  if (!n) return null;
  return (
    <span title={t("sidebar.loaded", { count: n })} aria-label={t("sidebar.loaded", { count: n })} className="text-2xs tabular-nums text-signal/80 group-hover:hidden">
      {n}
    </span>
  );
}

/** Ponto amarelo quando algum terminal do workspace pede atenção. */
function AttentionDot({ wsId, className }: { wsId: Id; className?: string }) {
  const on = useTerminals((s) => Object.values(s.status).some((v) => v.wsId === wsId && v.attention));
  return on ? <span aria-hidden className={cx("size-2 rounded-full bg-attention animate-pulse", className)} /> : null;
}
import { openHubDialog, openWorkspaceDialog } from "./dialogs";

// ---------- ações reutilizadas por menus e atalhos ----------

export async function duplicateWorkspace(id: Id) {
  const copyId = useApp.getState().duplicateWorkspace(id, i18n.t("common.copySuffix"));
  if (copyId) {
    await copyCanvas(id, copyId);
    useApp.getState().setActiveWorkspace(copyId);
  }
}

export async function deleteWorkspace(ws: Workspace, t: (k: string, o?: Record<string, string>) => string) {
  const ok = await confirmDialog(t("sidebar.confirmDeleteWorkspace", { name: ws.name }), {
    danger: true,
    confirmLabel: t("common.delete"),
  });
  if (!ok) return;
  useApp.getState().deleteWorkspace(ws.id);
  useCanvas.getState().drop(ws.id);
  await deleteCanvasFiles(ws.id);
  toast(t("sidebar.workspaceDeleted", { name: ws.name }));
}

function workspaceMenu(ws: Workspace, hubs: Hub[], t: (k: string, o?: Record<string, string>) => string): MenuItem[] {
  const others = hubs.filter((h) => h.id !== ws.hubId);
  return [
    { label: t("common.edit"), icon: <Pencil size={14} />, onSelect: () => openWorkspaceDialog(ws.id) },
    { label: t("common.duplicate"), icon: <Copy size={14} />, onSelect: () => void duplicateWorkspace(ws.id) },
    {
      label: t("sidebar.hibernate"),
      icon: <Moon size={14} />,
      onSelect: () => {
        hibernateWorkspace(ws.id);
        toast(t("sidebar.hibernated", { name: ws.name }));
      },
    },
    ...(others.length
      ? ([
          { type: "label", label: t("sidebar.moveTo") },
          ...others.map((h) => ({
            label: h.name,
            icon: <FolderInput size={14} />,
            onSelect: () => useApp.getState().moveWorkspaceToHub(ws.id, h.id),
          })),
        ] as MenuItem[])
      : []),
    { type: "separator" },
    { label: t("common.delete"), icon: <Trash2 size={14} />, danger: true, onSelect: () => void deleteWorkspace(ws, t) },
  ];
}

function hubMenu(hub: Hub, first: Hub, t: (k: string, o?: Record<string, string>) => string): MenuItem[] {
  const locked = hub.id === first.id;
  return [
    { label: t("sidebar.editHub"), icon: <Pencil size={14} />, onSelect: () => openHubDialog(hub.id) },
    { type: "separator" },
    {
      label: locked ? t("sidebar.firstHubLocked") : t("sidebar.deleteHub"),
      icon: <Trash2 size={14} />,
      danger: true,
      disabled: locked,
      onSelect: async () => {
        const ok = await confirmDialog(t("sidebar.confirmDeleteHub", { name: hub.name, first: first.name }), {
          danger: true,
          confirmLabel: t("common.delete"),
        });
        if (ok) useApp.getState().deleteHub(hub.id);
      },
    },
  ];
}

// ---------- componente ----------

export function Sidebar() {
  const { t } = useTranslation();
  const collapsed = useApp((s) => s.ui.sidebarCollapsed);
  const hubs = useApp((s) => s.hubs);
  const activeHubId = useApp((s) => s.activeHubId);
  const activeWsId = useApp((s) => s.activeWorkspaceId);
  const allWs = useApp((s) => s.workspaces);
  const list = allWs.filter((w) => w.hubId === activeHubId);
  const activeHub = hubs.find((h) => h.id === activeHubId);
  const [drag, setDrag] = useState<{ kind: "ws" | "hub"; id: Id } | null>(null);
  const [over, setOver] = useState<Id | null>(null);
  const tt = t as unknown as (k: string, o?: Record<string, string>) => string;

  const menuAt = (e: React.MouseEvent, items: MenuItem[]) => {
    e.preventDefault();
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    openMenu({ x: e.type === "contextmenu" ? e.clientX : r.right, y: e.type === "contextmenu" ? e.clientY : r.top, items });
  };

  const justDragged = useRef(false);

  /** Reordenar com o ponteiro: só vira arrasto depois de 5 px (senão é clique). */
  const startReorder = (e: React.PointerEvent, kind: "ws" | "hub", id: Id) => {
    if (e.button !== 0) return;
    const sx = e.clientX;
    const sy = e.clientY;
    let active = false;
    const targetAt = (x: number, y: number) => {
      const el = document.elementFromPoint(x, y);
      const item = el?.closest<HTMLElement>(`[data-reorder="${kind}"]`);
      if (item) return { ok: true, id: item.dataset.reorderId ?? null };
      // Workspace solto no espaço vazio da lista vai para o fim.
      if (kind === "ws" && el?.closest("[data-reorder-list]")) return { ok: true, id: null };
      return { ok: false, id: null };
    };
    const move = (ev: PointerEvent) => {
      if (!active) {
        if (Math.hypot(ev.clientX - sx, ev.clientY - sy) < 5) return;
        active = true;
        setDrag({ kind, id });
      }
      setOver(targetAt(ev.clientX, ev.clientY).id);
    };
    const up = (ev: PointerEvent) => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      if (active) {
        justDragged.current = true;
        setTimeout(() => (justDragged.current = false), 0);
        const tg = targetAt(ev.clientX, ev.clientY);
        if (tg.ok && tg.id !== id) {
          if (kind === "ws") useApp.getState().reorderWorkspace(id, tg.id);
          else if (tg.id !== hubs[0]?.id) useApp.getState().reorderHub(id, tg.id);
        }
      }
      setDrag(null);
      setOver(null);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  };

  return (
    <nav
      aria-label={t("sidebar.label")}
      className={cx(
        "h-full shrink-0 flex flex-col bg-bg border-r border-line-soft transition-[width] duration-150",
        collapsed ? "w-14" : "w-64",
      )}
    >
      {/* Cabeçalho */}
      <div className={cx("h-12 flex items-center gap-2 border-b border-line-soft", collapsed ? "justify-center" : "px-3")}>
        {!collapsed && (
          <>
            <span className="font-bold tracking-tight text-fg">
              ORCH<span className="text-accent">.</span>
            </span>
            <span className="text-2xs text-fg-3 truncate flex-1">{activeHub?.name}</span>
          </>
        )}
        <IconButton
          size="sm"
          label={collapsed ? t("sidebar.expand") : t("sidebar.collapse")}
          shortcut={shortcutLabel("app.toggleSidebar")}
          tooltipSide="right"
          onClick={() => useApp.getState().setUi({ sidebarCollapsed: !collapsed })}
        >
          {collapsed ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
        </IconButton>
      </div>

      {/* Workspaces */}
      <ul data-reorder-list className="flex-1 overflow-y-auto py-2 flex flex-col gap-0.5">
        {list.map((ws, i) => {
          const active = ws.id === activeWsId;
          const row = (
            <div
              role="button"
              tabIndex={0}
              aria-current={active ? "page" : undefined}
              data-reorder="ws"
              data-reorder-id={ws.id}
              onPointerDown={(e) => startReorder(e, "ws", ws.id)}
              onClick={() => !justDragged.current && useApp.getState().setActiveWorkspace(ws.id)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  useApp.getState().setActiveWorkspace(ws.id);
                }
                if (e.key === "ContextMenu" || (e.shiftKey && e.key === "F10")) menuAt(e as unknown as React.MouseEvent, workspaceMenu(ws, hubs, tt));
              }}
              onContextMenu={(e) => menuAt(e, workspaceMenu(ws, hubs, tt))}
              className={cx(
                "group relative flex items-center gap-2.5 rounded-md cursor-pointer select-none outline-offset-[-2px]",
                collapsed ? "mx-2 justify-center p-1.5" : "mx-2 px-2 h-10",
                active ? "bg-surface-2 text-fg" : "text-fg-2 hover:bg-surface hover:text-fg",
                over === ws.id && drag?.id !== ws.id && "before:absolute before:-top-px before:inset-x-1 before:h-0.5 before:bg-signal",
                drag?.id === ws.id && "opacity-40",
              )}
            >
              {active && <span aria-hidden className="absolute left-0 top-2 bottom-2 w-0.5 rounded-full" style={{ background: ws.color }} />}
              <span className="relative inline-flex">
                <WorkspaceIcon icon={ws.icon} color={ws.color} dim={!active} />
                <AttentionDot wsId={ws.id} className="absolute -top-0.5 -right-0.5 ring-2 ring-bg" />
              </span>
              {!collapsed && (
                <>
                  <span className={cx("flex-1 truncate text-sm", active && "font-semibold")}>{ws.name}</span>
                  <LoadedCount wsId={ws.id} />
                  {i < 9 && (
                    <span className="text-2xs text-fg-3 tabular-nums group-hover:hidden">{shortcutLabel(`workspace.goto${i + 1}` as const)}</span>
                  )}
                  <button
                    type="button"
                    aria-label={`${t("common.edit")}: ${ws.name}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      menuAt(e, workspaceMenu(ws, hubs, tt));
                    }}
                    className="hidden group-hover:inline-flex group-focus-within:inline-flex size-6 items-center justify-center rounded-sm text-fg-3 hover:text-fg hover:bg-surface-3"
                  >
                    <MoreHorizontal size={14} />
                  </button>
                </>
              )}
            </div>
          );
          return (
            <li key={ws.id}>
              {collapsed ? (
                <Tooltip label={ws.name} side="right">
                  {row}
                </Tooltip>
              ) : (
                row
              )}
            </li>
          );
        })}
        {list.length === 0 && !collapsed && <li className="px-4 py-3 text-xs text-fg-3">{t("sidebar.emptyHub")}</li>}
        <li className={cx(collapsed ? "mx-2 flex justify-center" : "mx-2")}>
          {collapsed ? (
            <IconButton label={t("sidebar.newWorkspace")} shortcut={shortcutLabel("workspace.new")} tooltipSide="right" onClick={() => openWorkspaceDialog()}>
              <Plus size={16} />
            </IconButton>
          ) : (
            <button
              type="button"
              onClick={() => openWorkspaceDialog()}
              className="w-full h-9 px-2 flex items-center gap-2.5 rounded-md text-sm text-fg-3 hover:text-fg hover:bg-surface"
            >
              <span className="size-7 inline-flex items-center justify-center rounded-md border border-dashed border-line">
                <Plus size={14} />
              </span>
              <span className="flex-1 text-left truncate">{t("sidebar.newWorkspace")}</span>
              <span className="text-2xs whitespace-nowrap">{shortcutLabel("workspace.new")}</span>
            </button>
          )}
        </li>
      </ul>

      {/* Hubs */}
      <div className="border-t border-line-soft p-2">
        {!collapsed && <div className="px-1 pb-1.5 text-2xs font-semibold uppercase tracking-wider text-fg-3">{t("sidebar.hubs")}</div>}
        <div role="tablist" aria-label={t("sidebar.hubs")} className={cx("flex gap-1", collapsed ? "flex-col items-center" : "flex-wrap")}>
          {hubs.map((hub, i) => {
            const active = hub.id === activeHubId;
            return (
              <Tooltip key={hub.id} label={hub.name} side={collapsed ? "right" : "top"}>
                <button
                  type="button"
                  role="tab"
                  aria-selected={active}
                  aria-label={hub.name}
                  data-reorder="hub"
                  data-reorder-id={hub.id}
                  onPointerDown={(e) => i > 0 && startReorder(e, "hub", hub.id)}
                  onClick={() => !justDragged.current && useApp.getState().setActiveHub(hub.id)}
                  onContextMenu={(e) => menuAt(e, hubMenu(hub, hubs[0]!, tt))}
                  className={cx(
                    "relative rounded-md p-0.5 border-2",
                    active ? "border-current" : "border-transparent hover:bg-surface",
                    drag?.kind === "hub" && over === hub.id && drag.id !== hub.id && "ring-2 ring-signal",
                    drag?.id === hub.id && "opacity-40",
                  )}
                  style={active ? { color: hub.color } : undefined}
                >
                  <WorkspaceIcon icon={hub.icon} color={hub.color} size={26} dim={!active} />
                  <HubAttentionDot hubId={hub.id} />
                </button>
              </Tooltip>
            );
          })}
          <IconButton size="sm" label={t("sidebar.newHub")} tooltipSide={collapsed ? "right" : "top"} onClick={() => openHubDialog()}>
            <Plus size={14} />
          </IconButton>
        </div>
      </div>
    </nav>
  );
}
