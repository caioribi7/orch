/** Casca do app: barra lateral | toolbar + canvas. Também liga todos os atalhos globais. */
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useApp, useActiveWorkspace } from "@/state/appStore";
import { useCanvas } from "@/state/canvasStore";
import { setLocale } from "@/core/i18n";
import { type ShortcutHandlers, dispatchShortcut } from "@/core/shortcuts";
import { ConfirmHost, MenuHost, PromptHost, ToastHost, Button, useMenu } from "@/design/ui";
import { CanvasView } from "@/canvas/CanvasView";
import * as ctl from "@/canvas/controller";
import { TOOLS } from "@/canvas/kinds";
import { Sidebar } from "@/features/workspaces/Sidebar";
import { WorkspaceDialogsHost, openWorkspaceDialog } from "@/features/workspaces/dialogs";
import { DesignSystemPage } from "@/features/design-system/DesignSystemPage";
import { Toolbar } from "./Toolbar";
import { useApplyTheme, useResolvedTheme } from "./theme";

function useGlobalShortcuts(toggleDesign: () => void, theme: "dark" | "light") {
  useEffect(() => {
    const app = () => useApp.getState();
    const gotoN = (n: number) => () => {
      const s = app();
      const ws = s.workspaces.filter((w) => w.hubId === s.activeHubId)[n];
      if (ws) s.setActiveWorkspace(ws.id);
    };
    const handlers: ShortcutHandlers = {
      "app.toggleSidebar": () => app().setUi({ sidebarCollapsed: !app().ui.sidebarCollapsed }),
      "app.toggleTheme": () => app().setUi({ theme: theme === "dark" ? "light" : "dark" }),
      "app.designSystem": toggleDesign,
      "workspace.new": () => openWorkspaceDialog(),
      "workspace.next": () => app().cycleWorkspace(1),
      "workspace.prev": () => app().cycleWorkspace(-1),
      ...Object.fromEntries(Array.from({ length: 9 }, (_, i) => [`workspace.goto${i + 1}`, gotoN(i)])),
      "canvas.undo": ctl.undo,
      "canvas.redo": ctl.redo,
      "canvas.delete": ctl.deleteSelection,
      "canvas.duplicate": ctl.duplicateSelection,
      "canvas.selectAll": ctl.selectAll,
      "canvas.deselect": () => {
        if (useCanvas.getState().tool !== "select") useCanvas.getState().setTool("select");
        else ctl.deselect();
      },
      "canvas.zoomIn": () => ctl.zoomBy(1.2),
      "canvas.zoomOut": () => ctl.zoomBy(1 / 1.2),
      "canvas.zoomReset": ctl.zoomReset,
      "canvas.zoomFit": ctl.zoomToFit,
      "canvas.zoomSelection": ctl.zoomToSelection,
      "canvas.nextNode": () => ctl.cycleNode(1),
      "canvas.prevNode": () => ctl.cycleNode(-1),
      "canvas.bringToFront": ctl.bringToFront,
      "canvas.sendToBack": ctl.sendToBack,
      "canvas.rename": () => void ctl.renameNode(),
      "canvas.toggleMinimap": () => app().setUi({ minimapVisible: !app().ui.minimapVisible }),
      "canvas.nudgeLeft": (e) => ctl.nudge(-1, 0, e.shiftKey),
      "canvas.nudgeRight": (e) => ctl.nudge(1, 0, e.shiftKey),
      "canvas.nudgeUp": (e) => ctl.nudge(0, -1, e.shiftKey),
      "canvas.nudgeDown": (e) => ctl.nudge(0, 1, e.shiftKey),
      ...Object.fromEntries(TOOLS.map((tl) => [tl.shortcut, () => useCanvas.getState().setTool(tl.id)])),
    };

    const onKey = (e: KeyboardEvent) => {
      // Diálogos e menus cuidam do próprio teclado.
      if (document.querySelector("[role=dialog]") || useMenu.getState().menu) return;
      // Em botões/links da sidebar etc., Enter/Espaço/setas são da navegação normal.
      const t = e.target as HTMLElement | null;
      const inChrome = t && t !== document.body && !t.closest("[data-canvas-viewport]");
      if (inChrome && /^(Arrow|Delete|Backspace)/.test(e.key) && !e.ctrlKey && !e.metaKey) return;
      dispatchShortcut(e, handlers);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggleDesign, theme]);
}

export default function App() {
  const { t } = useTranslation();
  const hydrated = useApp((s) => s.hydrated);
  const locale = useApp((s) => s.ui.locale);
  const ws = useActiveWorkspace();
  const [page, setPage] = useState<"canvas" | "design">("canvas");
  const theme = useResolvedTheme();
  useApplyTheme();
  useEffect(() => setLocale(locale), [locale]);
  // Trocar de workspace sempre volta para o canvas.
  useEffect(
    () =>
      useApp.subscribe((s, prev) => {
        if (s.activeWorkspaceId !== prev.activeWorkspaceId) setPage("canvas");
      }),
    [],
  );

  const [toggleDesign] = useState(() => () => setPage((p) => (p === "design" ? "canvas" : "design")));
  useGlobalShortcuts(toggleDesign, theme);

  if (!hydrated) {
    return (
      <div className="h-full grid place-items-center text-fg-3 text-sm" role="status">
        {t("app.loading")}
      </div>
    );
  }

  return (
    <div className="h-full flex bg-bg text-fg">
      <Sidebar />
      <main className="flex-1 min-w-0 flex flex-col">
        {page === "design" ? (
          <DesignSystemPage onBack={() => setPage("canvas")} />
        ) : (
          <>
            <Toolbar onDesignSystem={toggleDesign} />
            {ws ? (
              <CanvasView key={ws.id} ws={ws} />
            ) : (
              <div className="flex-1 grid place-items-center bg-canvas">
                <div className="flex flex-col items-center gap-3 text-fg-3">
                  <p className="text-sm">{t("canvas.noWorkspace")}</p>
                  <Button variant="primary" onClick={() => openWorkspaceDialog()}>
                    {t("sidebar.newWorkspace")}
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
      </main>
      <WorkspaceDialogsHost />
      <MenuHost />
      <PromptHost />
      <ConfirmHost />
      <ToastHost />
    </div>
  );
}
