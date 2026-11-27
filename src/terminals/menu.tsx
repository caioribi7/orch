/** Itens extras do menu de contexto de um nó de terminal. */
import { EyeOff, Maximize2, Moon, PanelLeft, PanelRight, RotateCcw, SlidersHorizontal, UserRound } from "lucide-react";
import i18n from "@/core/i18n";
import type { CanvasNode, Id } from "@/core/model";
import type { MenuItem } from "@/design/ui";
import { useApp } from "@/state/appStore";
import { useCanvas } from "@/state/canvasStore";
import { updateNodes } from "@/canvas/ops";
import { allRoles } from "./roles";
import { dockTerminal, restart, setBlur, unloadTerminal, useTerminals } from "./sessions";
import { openTerminalSettings } from "./TerminalSettings";
import { toggleLift } from "./LiftOverlay";

export function terminalMenuItems(wsId: Id, node: CanvasNode): MenuItem[] {
  if (node.kind !== "terminal" || !node.term) return [];
  const t = i18n.t.bind(i18n);
  const setRole = (roleId: string | undefined) => {
    const c = useCanvas.getState().canvases[wsId];
    if (!c) return;
    useCanvas.getState().commit(
      wsId,
      updateNodes(c.doc, [node.id], (n) => (n.term ? { ...n, term: { ...n.term, roleId } } : n)),
    );
    // As variáveis de ambiente do papel só valem num processo novo.
    void restart(node.id);
  };
  const docked = useTerminals.getState().docked?.id === node.id;
  const unloaded = !!useTerminals.getState().unloaded[node.id];
  return [
    { label: t("terminal.settings.title"), icon: <SlidersHorizontal size={14} />, onSelect: () => openTerminalSettings(wsId, node.id) },
    { label: t("terminal.lift"), icon: <Maximize2 size={14} />, onSelect: () => toggleLift(node.id) },
    docked
      ? { label: t("terminal.dock.undock"), icon: <PanelLeft size={14} />, onSelect: () => dockTerminal(node.id, null) }
      : { label: t("terminal.dock.right"), icon: <PanelRight size={14} />, onSelect: () => dockTerminal(node.id, "right") },
    { label: t("terminal.blur.hide"), icon: <EyeOff size={14} />, checked: !!node.term.blur, onSelect: () => setBlur(wsId, node.id, !node.term?.blur) },
    { label: t("terminal.restart"), icon: <RotateCcw size={14} />, onSelect: () => void restart(node.id) },
    ...(unloaded ? [] : [{ label: t("terminal.unload"), icon: <Moon size={14} />, onSelect: () => unloadTerminal(node.id) } as MenuItem]),
    { type: "label", label: t("terminal.qs.role") },
    { label: t("terminal.qs.noRole"), icon: <UserRound size={14} />, checked: !node.term.roleId, onSelect: () => setRole(undefined) },
    ...allRoles(useApp.getState().roles).map<MenuItem>((r) => ({
      label: r.name,
      icon: <span className="size-2.5 rounded-full inline-block" style={{ background: r.color }} />,
      checked: node.term?.roleId === r.id,
      onSelect: () => setRole(r.id),
    })),
    { type: "separator" },
  ];
}
