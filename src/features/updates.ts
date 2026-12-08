/**
 * Auto-update (tauri-plugin-updater). O app consulta o latest.json da última release do GitHub,
 * confere a assinatura do pacote com a chave pública do tauri.conf.json e instala.
 * A consulta não manda nenhum dado do usuário: só baixa um JSON público. Dá para desligar em Settings.
 */
import { create } from "zustand";
import type { Update } from "@tauri-apps/plugin-updater";
import i18n from "i18next";
import { isTauri } from "@/core/storage";
import { toast } from "@/design/ui/Toast";
import { useApp } from "@/state/appStore";

type Status = "idle" | "checking" | "none" | "available" | "downloading" | "error";

export const useUpdates = create<{ status: Status; version?: string; progress?: number; error?: string }>()(() => ({
  status: "idle",
}));

let pending: Update | null = null;
const FIRST_CHECK_MS = 8_000;
const EVERY_MS = 6 * 60 * 60 * 1000;

/** Procura uma versão nova. `silent`: não avisa quando já está atualizado nem quando falha. */
export async function checkForUpdate(silent = false): Promise<void> {
  if (!isTauri) return;
  const st = useUpdates.getState().status;
  if (st === "checking" || st === "downloading") return;
  useUpdates.setState({ status: "checking", error: undefined });
  try {
    const { check } = await import("@tauri-apps/plugin-updater");
    const update = await check();
    if (!update) {
      useUpdates.setState({ status: "none" });
      if (!silent) toast(i18n.t("updates.upToDate"));
      return;
    }
    pending = update;
    useUpdates.setState({ status: "available", version: update.version });
    toast(i18n.t("updates.available", { version: update.version }), { label: i18n.t("updates.install"), run: () => void installUpdate() }, 60_000);
  } catch (e) {
    useUpdates.setState({ status: "error", error: String(e) });
    if (!silent) toast(i18n.t("updates.failed"));
  }
}

/** Baixa, instala e reinicia o app. No Windows o instalador fecha o app sozinho. */
export async function installUpdate(): Promise<void> {
  if (!pending) return;
  let total = 0;
  let got = 0;
  useUpdates.setState({ status: "downloading", progress: 0 });
  try {
    await pending.downloadAndInstall((ev) => {
      if (ev.event === "Started") total = ev.data.contentLength ?? 0;
      else if (ev.event === "Progress") {
        got += ev.data.chunkLength;
        if (total) useUpdates.setState({ progress: Math.min(100, Math.round((got / total) * 100)) });
      }
    });
    const { relaunch } = await import("@tauri-apps/plugin-process");
    await relaunch();
  } catch (e) {
    useUpdates.setState({ status: "error", error: String(e) });
    toast(i18n.t("updates.failed"));
  }
}

/** Liga a checagem automática (ao abrir e a cada 6 h), se o usuário não desligou. */
export function startUpdateCheck(): () => void {
  if (!isTauri) return () => {};
  const run = () => useApp.getState().ui.checkUpdates !== false && void checkForUpdate(true);
  const first = setTimeout(run, FIRST_CHECK_MS);
  const every = setInterval(run, EVERY_MS);
  return () => (clearTimeout(first), clearInterval(every));
}
