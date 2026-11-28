/**
 * Barra contextual em cima da seleção: alinhar, distribuir, Tidy, agrupar, travar e apagar.
 * Fica em coordenadas de tela (não escala com o zoom) e some durante gestos.
 */
import { useTranslation } from "react-i18next";
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignHorizontalDistributeCenter,
  AlignStartHorizontal,
  AlignStartVertical,
  AlignVerticalDistributeCenter,
  BookMarked,
  Group,
  LayoutGrid,
  Lock,
  LockOpen,
  Trash2,
  Ungroup,
  UsersRound,
} from "lucide-react";
import type { Camera, Id } from "@/core/model";
import { useCanvas } from "@/state/canvasStore";
import { shortcutLabel } from "@/core/shortcuts";
import { IconButton } from "@/design/ui";
import { boundsOf } from "./camera";
import * as ctl from "./controller";
import { squadSelection } from "./squadActions";

export function SelectionBar({ wsId, camera, hidden }: { wsId: Id; camera: Camera; hidden: boolean }) {
  const { t } = useTranslation();
  const sel = useCanvas((s) => s.canvases[wsId]?.selection);
  const doc = useCanvas((s) => s.canvases[wsId]?.doc);
  if (hidden || !sel?.length || !doc) return null;
  const nodes = sel.map((id) => doc.nodes[id]).filter((n) => !!n);
  const b = boundsOf(nodes.map((n) => ({ x: n.x, y: n.y - (n.kind === "group" ? 36 : 0), w: n.w, h: n.h })));
  if (!b) return null;
  const plain = nodes.filter((n) => n.kind !== "group");
  const hasGroup = nodes.some((n) => n.kind === "group") || plain.some((n) => Object.values(doc.nodes).some((g) => g.group?.members.includes(n.id)));
  const locked = nodes.every((n) => n.locked);
  const left = b.x * camera.zoom + camera.x + (b.w * camera.zoom) / 2;
  const top = b.y * camera.zoom + camera.y - 52;
  const sep = <span aria-hidden className="w-px h-5 bg-line mx-0.5" />;
  const btn = (label: string, icon: React.ReactNode, onClick: () => void, shortcut?: string) => (
    <IconButton size="sm" label={label} shortcut={shortcut} onClick={onClick}>
      {icon}
    </IconButton>
  );

  return (
    <div
      role="toolbar"
      aria-label={t("canvas.selectionBar", { count: nodes.length })}
      onPointerDown={(e) => e.stopPropagation()}
      style={{ left, top: Math.max(8, top) }}
      className="absolute -translate-x-1/2 z-20 flex items-center gap-0.5 p-1 rounded-lg bg-glass border border-line shadow-md backdrop-blur"
    >
      {plain.length >= 2 && (
        <>
          {btn(t("canvas.align.left"), <AlignStartVertical size={15} />, () => ctl.alignSelection("left"))}
          {btn(t("canvas.align.centerX"), <AlignCenterVertical size={15} />, () => ctl.alignSelection("centerX"))}
          {btn(t("canvas.align.right"), <AlignEndVertical size={15} />, () => ctl.alignSelection("right"))}
          {btn(t("canvas.align.top"), <AlignStartHorizontal size={15} />, () => ctl.alignSelection("top"))}
          {btn(t("canvas.align.middle"), <AlignCenterHorizontal size={15} />, () => ctl.alignSelection("middle"))}
          {btn(t("canvas.align.bottom"), <AlignEndHorizontal size={15} />, () => ctl.alignSelection("bottom"))}
          {plain.length >= 3 && (
            <>
              {btn(t("canvas.align.distributeX"), <AlignHorizontalDistributeCenter size={15} />, () => ctl.distributeSelection("x"))}
              {btn(t("canvas.align.distributeY"), <AlignVerticalDistributeCenter size={15} />, () => ctl.distributeSelection("y"))}
            </>
          )}
          {sep}
          {btn(t("canvas.tidy.label"), <LayoutGrid size={15} />, ctl.tidySelection, shortcutLabel("canvas.tidy"))}
          {btn(t("canvas.group"), <Group size={15} />, ctl.groupSelection, shortcutLabel("canvas.group"))}
        </>
      )}
      {nodes.filter((n) => n.kind === "terminal").length >= 2 && btn(t("squad.create"), <UsersRound size={15} />, squadSelection, shortcutLabel("canvas.squad"))}
      {nodes.filter((n) => n.kind === "note").length >= 2 && btn(t("binder.putIn"), <BookMarked size={15} />, ctl.binderSelection, shortcutLabel("canvas.binder"))}
      {hasGroup && btn(t("canvas.ungroup"), <Ungroup size={15} />, ctl.ungroupSelection, shortcutLabel("canvas.ungroup"))}
      {btn(locked ? t("canvas.menu.unlock") : t("canvas.menu.lock"), locked ? <LockOpen size={15} /> : <Lock size={15} />, () => ctl.toggleLock())}
      {btn(t("common.delete"), <Trash2 size={15} />, ctl.deleteSelection, shortcutLabel("canvas.delete"))}
    </div>
  );
}
