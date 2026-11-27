/** Controles de zoom no canto inferior direito. */
import { useTranslation } from "react-i18next";
import { Map as MapIcon, Maximize, Minus, Plus } from "lucide-react";
import { IconButton } from "@/design/ui";
import { shortcutLabel } from "@/core/shortcuts";
import { useApp } from "@/state/appStore";
import * as ctl from "./controller";

export function ZoomControls({ zoom }: { zoom: number }) {
  const { t } = useTranslation();
  const minimap = useApp((s) => s.ui.minimapVisible);
  return (
    <div className="flex items-center gap-0.5 p-1 rounded-md bg-glass border border-line backdrop-blur shadow-sm">
      <IconButton size="sm" tooltipSide="top" label={t("canvas.zoom.minimap")} shortcut={shortcutLabel("canvas.toggleMinimap")} active={minimap} onClick={() => useApp.getState().setUi({ minimapVisible: !minimap })}>
        <MapIcon size={15} />
      </IconButton>
      <IconButton size="sm" tooltipSide="top" label={t("canvas.zoom.out")} shortcut={shortcutLabel("canvas.zoomOut")} onClick={() => ctl.zoomBy(1 / 1.2)}>
        <Minus size={15} />
      </IconButton>
      <button
        type="button"
        onClick={ctl.zoomReset}
        aria-label={t("canvas.zoom.reset")}
        title={t("canvas.zoom.reset")}
        className="h-7 w-14 rounded-sm text-xs tabular-nums text-fg-2 hover:bg-surface-2 hover:text-fg"
      >
        {Math.round(zoom * 100)}%
      </button>
      <IconButton size="sm" tooltipSide="top" label={t("canvas.zoom.in")} shortcut={shortcutLabel("canvas.zoomIn")} onClick={() => ctl.zoomBy(1.2)}>
        <Plus size={15} />
      </IconButton>
      <IconButton size="sm" tooltipSide="top" label={t("canvas.zoom.fit")} shortcut={shortcutLabel("canvas.zoomFit")} onClick={ctl.zoomToFit}>
        <Maximize size={15} />
      </IconButton>
    </div>
  );
}
