/** Barra superior: ferramentas do canvas, desfazer/refazer, tema e atalhos para telas futuras. */
import { useTranslation } from "react-i18next";
import { openCommandBar } from "@/features/CommandBar";
import { openSettings } from "@/features/Settings";
import { Bell, BellOff, Blocks, Coffee, Command, Moon, Palette, Redo2, Settings, Sun, Undo2 } from "lucide-react";
import { openSkillStore } from "@/features/SkillStore";
import { useApp, useActiveWorkspace } from "@/state/appStore";
import { useCanvas } from "@/state/canvasStore";
import { shortcutLabel } from "@/core/shortcuts";
import { IconButton } from "@/design/ui";
import { TOOLS } from "@/canvas/kinds";
import * as ctl from "@/canvas/controller";
import { WorkspaceIcon } from "@/features/workspaces/WorkspaceIcon";
import { useResolvedTheme } from "./theme";

export function Toolbar({ onDesignSystem }: { onDesignSystem: () => void }) {
  const { t } = useTranslation();
  const ws = useActiveWorkspace();
  const tool = useCanvas((s) => s.tool);
  const canUndo = useCanvas((s) => (ws ? (s.canvases[ws.id]?.history.past.length ?? 0) > 0 : false));
  const canRedo = useCanvas((s) => (ws ? (s.canvases[ws.id]?.history.future.length ?? 0) > 0 : false));
  const theme = useResolvedTheme();
  const keepAwake = useApp((s) => s.ui.keepAwake);
  const notifications = useApp((s) => s.ui.notifications);
  const toggleTheme = () => useApp.getState().setUi({ theme: theme === "dark" ? "light" : "dark" });

  return (
    <header className="h-12 shrink-0 flex items-center gap-3 px-3 border-b border-line-soft bg-bg">
      <div className="flex items-center gap-2 min-w-0 w-72">
        {ws && <WorkspaceIcon icon={ws.icon} color={ws.color} size={22} />}
        <h1 className="text-sm font-semibold truncate">{ws?.name ?? t("app.name")}</h1>
      </div>

      <div role="toolbar" aria-label={t("toolbar.label")} className="mx-auto flex items-center gap-0.5 p-1 rounded-lg bg-surface border border-line-soft">
        {TOOLS.map(({ id, icon: Icon, shortcut }, i) => (
          <span key={id} className="contents">
            {i === 2 && <span aria-hidden className="w-px h-5 bg-line mx-1" />}
            <IconButton
              size="sm"
              label={t(`toolbar.tools.${id}`)}
              shortcut={shortcutLabel(shortcut)}
              active={tool === id}
              disabled={!ws}
              onClick={() => useCanvas.getState().setTool(id)}
            >
              <Icon size={16} />
            </IconButton>
          </span>
        ))}
      </div>

      <div className="flex items-center gap-0.5 w-72 justify-end">
        <IconButton label={t("common.undo")} shortcut={shortcutLabel("canvas.undo")} disabled={!canUndo} onClick={ctl.undo}>
          <Undo2 size={16} />
        </IconButton>
        <IconButton label={t("common.redo")} shortcut={shortcutLabel("canvas.redo")} disabled={!canRedo} onClick={ctl.redo}>
          <Redo2 size={16} />
        </IconButton>
        <span aria-hidden className="w-px h-5 bg-line mx-1" />
        <IconButton
          label={keepAwake ? t("toolbar.keepAwakeOn") : t("toolbar.keepAwake")}
          active={keepAwake}
          aria-pressed={keepAwake}
          onClick={() => useApp.getState().setUi({ keepAwake: !keepAwake })}
        >
          <Coffee size={16} />
        </IconButton>
        <IconButton
          label={notifications ? t("toolbar.notificationsOn") : t("toolbar.notificationsOff")}
          aria-pressed={notifications}
          onClick={() => useApp.getState().setUi({ notifications: !notifications })}
        >
          {notifications ? <Bell size={16} /> : <BellOff size={16} />}
        </IconButton>
        <IconButton label={t("toolbar.skills")} shortcut={shortcutLabel("app.skills")} onClick={openSkillStore}>
          <Blocks size={16} />
        </IconButton>
        <IconButton label={t("toolbar.commandBar")} shortcut={shortcutLabel("app.commandBar")} onClick={() => openCommandBar(false)}>
          <Command size={16} />
        </IconButton>
        <IconButton label={t("toolbar.designSystem")} shortcut={shortcutLabel("app.designSystem")} onClick={onDesignSystem}>
          <Palette size={16} />
        </IconButton>
        <IconButton label={t("toolbar.theme")} shortcut={shortcutLabel("app.toggleTheme")} onClick={toggleTheme}>
          {theme === "dark" ? <Sun size={16} /> : <Moon size={16} />}
        </IconButton>
        <IconButton label={t("toolbar.settings")} shortcut={shortcutLabel("app.settings")} tooltipSide="left" onClick={() => openSettings()}>
          <Settings size={16} />
        </IconButton>
      </div>
    </header>
  );
}
