/**
 * Falar com um terminal e esperar a resposta (chat, Command Bar "Perguntar…" e rotinas).
 * A resposta acaba quando o terminal pede atenção ou fica quieto por alguns segundos.
 */
import { invoke } from "@tauri-apps/api/core";
import type { Id } from "@/core/model";
import { isTauri } from "@/core/storage";
import { useApp } from "@/state/appStore";
import { useCanvas } from "@/state/canvasStore";
import { debugBuffer, typeIntoTerminal, useTerminals } from "@/terminals/sessions";
import { extractReply } from "./pure";

const QUIET_MS = 6000;

export function sendKeys(id: Id, data: string) {
  if (isTauri) void invoke("pty_write", { id, data }).catch(() => {});
}

/** Envia `text` e resolve com a resposta. `signal` cancela a espera (a mensagem já foi). */
export function askTerminal(id: Id, text: string, signal?: AbortSignal, timeoutMs = 30 * 60_000): Promise<string> {
  const start = debugBuffer(id).length;
  if (!typeIntoTerminal(id, text)) return Promise.reject(new Error("terminal is not running"));
  const t0 = Date.now();
  return new Promise((resolve, reject) => {
    let last = "";
    let lastChange = Date.now();
    const finish = () => {
      window.clearInterval(h);
      resolve(extractReply(debugBuffer(id).slice(Math.max(0, start - 2)), text));
    };
    const h = window.setInterval(() => {
      if (signal?.aborted) {
        window.clearInterval(h);
        return reject(new Error("aborted"));
      }
      const lines = debugBuffer(id);
      const snap = lines.slice(-30).join("\n");
      if (snap !== last) {
        last = snap;
        lastChange = Date.now();
      }
      const st = useTerminals.getState().status[id];
      const elapsed = Date.now() - t0;
      if (st?.state === "exited" || elapsed > timeoutMs) return finish();
      if (elapsed > 2500 && (st?.attention || Date.now() - lastChange > QUIET_MS)) finish();
    }, 700);
  });
}

/** O terminal "da vez": o que tem foco, o levantado (Lift) ou o único selecionado. */
export function currentTerminal(): { id: Id; wsId: Id } | null {
  const wsId = useApp.getState().activeWorkspaceId;
  if (!wsId) return null;
  const doc = useCanvas.getState().canvases[wsId]?.doc;
  const isTerm = (id?: string | null) => !!id && doc?.nodes[id]?.kind === "terminal";
  const focused = (document.activeElement as HTMLElement | null)?.closest<HTMLElement>("[data-node]")?.dataset.node;
  if (isTerm(focused)) return { id: focused!, wsId };
  const lifted = useTerminals.getState().lifted;
  if (isTerm(lifted)) return { id: lifted!, wsId };
  const sel = useCanvas.getState().canvases[wsId]?.selection ?? [];
  const t = [...sel].find((id) => isTerm(id));
  return t ? { id: t, wsId } : null;
}
