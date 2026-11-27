/**
 * Integrações com o sistema que valem para o app inteiro:
 * - temas importados carregados no início;
 * - "manter acordado" (impede o computador de dormir enquanto os agentes trabalham);
 * - voltar à janela depois de uma notificação leva ao terminal que pediu atenção;
 * - segurar Alt mostra os números 1–9 dos terminais;
 * - soltar arquivos do sistema num terminal cola o caminho deles.
 */
import { useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";
import { isTauri } from "@/core/storage";
import type { Id } from "@/core/model";
import { useApp } from "@/state/appStore";
import { takePendingFocus } from "./notify";
import { dropPaths, refreshTerminalThemes, useTerminals } from "./sessions";
import { addPaths } from "@/canvas/controller";
import { loadImportedThemes } from "./themeStore";

export function setKeepAwake(on: boolean) {
  useApp.getState().setUi({ keepAwake: on });
}

export function useTerminalSystem(goTo: (wsId: Id, id: Id) => unknown) {
  useEffect(() => {
    void loadImportedThemes().then(refreshTerminalThemes);
  }, []);

  // Manter acordado: segue a preferência (inclusive a salva da última vez).
  const keepAwake = useApp((s) => s.ui.keepAwake);
  useEffect(() => {
    if (isTauri) void invoke("keep_awake", { on: keepAwake }).catch(() => {});
  }, [keepAwake]);

  useEffect(() => {
    const onFocus = () => {
      const p = takePendingFocus();
      if (p) void goTo(p.wsId, p.id);
    };
    const showNums = (on: boolean) => {
      if (useTerminals.getState().showNumbers !== on) useTerminals.setState({ showNumbers: on });
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Alt" && !e.ctrlKey && !e.metaKey && !e.shiftKey) showNums(true);
      else if (!e.altKey) showNums(false);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === "Alt") showNums(false);
    };
    const onBlur = () => showNums(false);
    window.addEventListener("focus", onFocus);
    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("keyup", onKeyUp, true);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("keyup", onKeyUp, true);
      window.removeEventListener("blur", onBlur);
    };
  }, [goTo]);

  // Arrastar arquivos do Explorer/Finder. O Tauri entrega a posição em pixels físicos.
  useEffect(() => {
    if (!isTauri) return;
    let off: (() => void) | undefined;
    let cancelled = false;
    void import("@tauri-apps/api/webview").then(async ({ getCurrentWebview }) => {
      const un = await getCurrentWebview().onDragDropEvent((ev) => {
        if (ev.payload.type !== "drop") return;
        const dpr = window.devicePixelRatio || 1;
        const { x, y } = ev.payload.position;
        const el = document.elementFromPoint(x / dpr, y / dpr);
        const host = el?.closest<HTMLElement>("[data-term-id]");
        const id = host?.dataset.termId;
        if (id) {
          void dropPaths(id, ev.payload.paths);
          return;
        }
        // Fora de um terminal mas dentro do canvas: vira nós (arquivo, mídia, nota .md, pasta).
        const viewport = el?.closest<HTMLElement>("[data-canvas-viewport]");
        if (viewport) {
          const r = viewport.getBoundingClientRect();
          void addPaths(ev.payload.paths, { x: x / dpr - r.left, y: y / dpr - r.top });
        }
      });
      if (cancelled) un();
      else off = un;
    });
    return () => {
      cancelled = true;
      off?.();
    };
  }, []);
}
