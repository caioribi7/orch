/** Casca do app: barra lateral | toolbar + canvas. Também liga todos os atalhos globais. */
import * as cables from "@/canvas/cables/actions";
import { exportCanvasImage } from "@/canvas/exportImage";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import i18n from "@/core/i18n";

const i18nT = (k: string) => i18n.t(k);
import { useApp, useActiveWorkspace } from "@/state/appStore";
import { useCanvas } from "@/state/canvasStore";
import { setLocale } from "@/core/i18n";
import { type ShortcutHandlers, dispatchShortcut, setActionHandlers } from "@/core/shortcuts";
import { CommandBarHost, openCommandBar } from "@/features/CommandBar";
import { ComposerHost, toggleComposer } from "@/features/Composer";
import { ChatHost, toggleChat } from "@/features/Chat";
import { BlueprintsHost, exportWorkspace, openBlueprints, startImportWorkspace } from "@/features/Blueprints";
import { SkillStoreHost, openSkillStore } from "@/features/SkillStore";
import { RoutinesHost, openRoutines, startRoutines } from "@/features/Routines";
import { RoomsDialogHost, openRooms } from "@/code/RoomsDialog";
import { SettingsHost, applyShortcutPrefs, openSettings, startAutoBackup } from "@/features/Settings";
import { ComputerHost } from "@/computer/ComputerHost";
import { startUpdateCheck } from "@/features/updates";
import { QuickLookHost } from "@/code/QuickLook";
import { DigestHost, startDigestWatcher, toggleDigest } from "@/features/Digest";
import { ConfirmHost, MenuHost, PromptHost, ToastHost, Button, useMenu } from "@/design/ui";
import { CanvasView } from "@/canvas/CanvasView";
import { squadSelection } from "@/canvas/squadActions";
import { LinkDialogHost } from "@/canvas/cables/links";
import * as ctl from "@/canvas/controller";
import { TOOLS } from "@/canvas/kinds";
import { Sidebar } from "@/features/workspaces/Sidebar";
import { WorkspaceDialogsHost, openWorkspaceDialog } from "@/features/workspaces/dialogs";
import { DesignSystemPage } from "@/features/design-system/DesignSystemPage";
import { Toolbar } from "./Toolbar";
import { DockPanel, LiftOverlay, cycleLift, jumpToTerminal } from "@/terminals/LiftOverlay";
import { RolesDialogHost } from "@/terminals/RolesDialog";
import { TerminalSettingsHost } from "@/terminals/TerminalSettings";
import { attentionList, focusTerminal, refreshTerminalThemes, toggleScrollLock, useTerminals } from "@/terminals/sessions";
import { currentTerminal } from "@/features/agentIO";
import { useTerminalSystem } from "@/terminals/system";
import { openMenu } from "@/design/ui";
import { loadCanvas } from "@/state/persist";

/** Vai até um terminal (troca de workspace se precisar), seleciona, centraliza e foca. */
async function goToTerminal(wsId: string, id: string) {
  const app = useApp.getState();
  if (app.activeWorkspaceId !== wsId) {
    app.setActiveWorkspace(wsId);
    await loadCanvas(wsId);
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  }
  useCanvas.getState().setSelection(wsId, [id]);
  ctl.focusNode(id);
  focusTerminal(id);
}

function nextAttention() {
  const list = attentionList();
  if (!list.length) return;
  const sel = useCanvas.getState().canvases[useApp.getState().activeWorkspaceId ?? ""]?.selection[0];
  const i = list.findIndex((x) => x.id === sel);
  const next = list[(i + 1) % list.length]!;
  void goToTerminal(next.wsId, next.id);
}

function showAttentionList() {
  const list = attentionList();
  const { workspaces } = useApp.getState();
  const items = list.map((x) => {
    const ws = workspaces.find((w) => w.id === x.wsId);
    const node = useCanvas.getState().canvases[x.wsId]?.doc.nodes[x.id];
    return { label: `${ws?.name ?? "?"} · ${node?.title ?? "?"}`, onSelect: () => void goToTerminal(x.wsId, x.id) };
  });
  openMenu({
    x: window.innerWidth / 2 - 140,
    y: 120,
    items: items.length ? items : [{ type: "label", label: i18nT("terminal.noAttention") }],
  });
}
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
      "app.commandBar": () => openCommandBar(false),
      "app.elements": () => openCommandBar(true),
      "app.blueprints": openBlueprints,
      "app.skills": openSkillStore,
      "app.routines": openRoutines,
      "app.rooms": openRooms,
      "app.settings": () => openSettings(),
      "app.digest": toggleDigest,
      "workspace.export": () => void exportWorkspace(),
      "workspace.import": () => void startImportWorkspace(),
      "terminal.composer": toggleComposer,
      "terminal.chat": toggleChat,
      "terminal.scrollLock": () => {
        const cur = currentTerminal();
        if (cur) toggleScrollLock(cur.id);
      },
      "workspace.new": () => openWorkspaceDialog(),
      "workspace.next": () => app().cycleWorkspace(1),
      "workspace.prev": () => app().cycleWorkspace(-1),
      ...Object.fromEntries(Array.from({ length: 9 }, (_, i) => [`workspace.goto${i + 1}`, gotoN(i)])),
      "canvas.undo": ctl.undo,
      "canvas.redo": ctl.redo,
      "canvas.delete": ctl.deleteSelection,
      "canvas.duplicate": ctl.duplicateSelection,
      "canvas.selectAll": ctl.selectAll,
      "canvas.group": ctl.groupSelection,
      "canvas.ungroup": ctl.ungroupSelection,
      "canvas.tidy": ctl.tidySelection,
      "canvas.binder": ctl.binderSelection,
      "canvas.squad": squadSelection,
      "canvas.exportImage": () => void exportCanvasImage("file"),
      "canvas.connect": cables.connectSelection,
      "canvas.nextLinked": () => cables.jumpLinked(1),
      "canvas.prevLinked": () => cables.jumpLinked(-1),
      "canvas.chainNote": cables.chainNote,
      "draw.thinner": () => ctl.stepDrawWidth(-1),
      "draw.thicker": () => ctl.stepDrawWidth(1),
      "canvas.deselect": () => {
        if (useCanvas.getState().tool !== "select") useCanvas.getState().setTool("select");
        else ctl.deselect();
      },
      "canvas.zoomIn": () => ctl.zoomBy(1.2),
      "canvas.zoomOut": () => ctl.zoomBy(1 / 1.2),
      "canvas.zoomReset": ctl.zoomReset,
      "canvas.zoomFit": ctl.zoomToFit,
      "canvas.zoomSelection": ctl.zoomToSelection,
      "canvas.nextNode": () => (useTerminals.getState().lifted ? cycleLift(1) : ctl.cycleNode(1)),
      "canvas.prevNode": () => (useTerminals.getState().lifted ? cycleLift(-1) : ctl.cycleNode(-1)),
      "terminal.liftNext": () => (useTerminals.getState().lifted ? cycleLift(1) : ctl.cycleNode(1)),
      "terminal.liftPrev": () => (useTerminals.getState().lifted ? cycleLift(-1) : ctl.cycleNode(-1)),
      ...Object.fromEntries(Array.from({ length: 9 }, (_, i) => [`terminal.jump${i + 1}`, () => jumpToTerminal(i)])),
      "canvas.bringToFront": ctl.bringToFront,
      "canvas.sendToBack": ctl.sendToBack,
      "canvas.rename": () => void ctl.renameNode(),
      "terminal.nextAttention": nextAttention,
      "terminal.attentionList": showAttentionList,
      "canvas.toggleMinimap": () => app().setUi({ minimapVisible: !app().ui.minimapVisible }),
      "canvas.nudgeLeft": (e) => ctl.nudge(-1, 0, e.shiftKey),
      "canvas.nudgeRight": (e) => ctl.nudge(1, 0, e.shiftKey),
      "canvas.nudgeUp": (e) => ctl.nudge(0, -1, e.shiftKey),
      "canvas.nudgeDown": (e) => ctl.nudge(0, 1, e.shiftKey),
      ...Object.fromEntries(TOOLS.map((tl) => [tl.shortcut, () => useCanvas.getState().setTool(tl.id)])),
    };

    setActionHandlers(handlers);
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
  useEffect(() => refreshTerminalThemes(), [theme]);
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
  useEffect(() => startRoutines(), []);
  useEffect(() => startDigestWatcher(), []);
  useEffect(() => applyShortcutPrefs(), []);
  useEffect(() => startAutoBackup(), []);
  useEffect(() => startUpdateCheck(), []);
  useTerminalSystem(goToTerminal);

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
              <div className="flex-1 min-h-0 flex">
                <DockPanel side="left" />
                <div className="flex-1 min-w-0 flex flex-col">
                  <CanvasView key={ws.id} ws={ws} />
                </div>
                <DockPanel side="right" />
              </div>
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
      <LiftOverlay />
      <WorkspaceDialogsHost />
      <RolesDialogHost />
      <TerminalSettingsHost />
      <MenuHost />
      <PromptHost />
      <ConfirmHost />
      <LinkDialogHost />
      <CommandBarHost />
      <ComposerHost />
      <ChatHost />
      <BlueprintsHost />
      <SkillStoreHost />
      <RoutinesHost />
      <RoomsDialogHost />
      <SettingsHost />
      <DigestHost />
      <ComputerHost />
      <QuickLookHost />
      <ToastHost />
    </div>
  );
}
