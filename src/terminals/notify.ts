/**
 * Notificação do sistema quando um terminal pede atenção e a janela do ORCH está sem foco.
 * Ao voltar para a janela (clicando na notificação ou não) em até 2 min, o ORCH leva você
 * direto a esse terminal.
 */
import { isTauri } from "@/core/storage";
import i18n from "@/core/i18n";
import type { Id } from "@/core/model";
import { useApp } from "@/state/appStore";
import { useCanvas } from "@/state/canvasStore";

let pending: { wsId: Id; id: Id; at: number } | null = null;
let granted: boolean | null = null;

export async function notifyAttention(wsId: Id, id: Id) {
  if (!isTauri || document.hasFocus() || !useApp.getState().ui.notifications) return;
  const n = await import("@tauri-apps/plugin-notification");
  if (granted === null) {
    granted = await n.isPermissionGranted();
    if (!granted) granted = (await n.requestPermission()) === "granted";
  }
  if (!granted) return;
  const ws = useApp.getState().workspaces.find((w) => w.id === wsId);
  const node = useCanvas.getState().canvases[wsId]?.doc.nodes[id];
  pending = { wsId, id, at: Date.now() };
  n.sendNotification({
    title: `ORCH · ${ws?.name ?? ""}`,
    body: i18n.t("terminal.notifyBody", { name: node?.title ?? "Terminal" }),
  });
}

/** Chamado pelo App quando a janela ganha foco. Devolve o terminal a focar, se houver. */
export function takePendingFocus(): { wsId: Id; id: Id } | null {
  const p = pending;
  pending = null;
  return p && Date.now() - p.at < 120_000 ? p : null;
}
