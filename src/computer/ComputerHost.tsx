/**
 * Interface do Computer Use: pedido de aprovação (Permitir / 1 hora / Negar), faixa "em uso"
 * com Parar tudo, e Esc 3× seguidos no ORCH para parar tudo.
 * Também aqui: confirmação ao fechar a janela com agentes rodando.
 */
import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { MonitorCog, Square } from "lucide-react";
import { Button, Dialog } from "@/design/ui";
import { confirmDialog } from "@/design/ui/Dialog";
import { isTauri } from "@/core/storage";
import i18n from "@/core/i18n";
import { useApp } from "@/state/appStore";
import { useTerminals } from "@/terminals/sessions";
import { answer, stopAll, useComputer } from "./computer";

/** Esc 3× em até 1,5 s = parar tudo (só quando algum agente está usando o computador). */
function useEscStop() {
  useEffect(() => {
    let hits: number[] = [];
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || !Object.keys(useComputer.getState().active).length) return;
      const now = Date.now();
      hits = [...hits.filter((h) => now - h < 1500), now];
      if (hits.length >= 3) {
        hits = [];
        stopAll();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, []);
}

/** Pergunta antes de fechar se há agentes rodando (Configurações → Geral). */
function useCloseGuard() {
  useEffect(() => {
    if (!isTauri) return;
    const w = getCurrentWindow();
    let busy = false;
    const un = w.onCloseRequested(async (e) => {
      const running = Object.values(useTerminals.getState().status).filter((s) => s.state === "running").length;
      if (!running || useApp.getState().ui.confirmClose === false || busy) return;
      e.preventDefault();
      busy = true;
      const yes = await confirmDialog(i18n.t("computer.confirmClose", { count: running }), { danger: true });
      busy = false;
      if (yes) await w.destroy();
    });
    return () => void un.then((f) => f());
  }, []);
}

export function ComputerHost() {
  const { t } = useTranslation();
  const req = useComputer((s) => s.requests[0]);
  const active = useComputer((s) => s.active);
  useEscStop();
  useCloseGuard();
  const users = Object.values(active);
  return (
    <>
      {users.length > 0 && (
        <div role="status" className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 flex items-center gap-3 px-3 py-2 rounded-lg bg-surface border border-attention shadow-lg text-sm">
          <MonitorCog className="size-4 text-attention" aria-hidden />
          <span>{t("computer.inUse", { list: users.map((u) => `${u.name} → ${u.app}`).join(", ") })}</span>
          <Button variant="danger" onClick={stopAll}>
            <Square className="size-3.5" aria-hidden /> {t("computer.stopAll")}
          </Button>
          <span className="text-2xs text-fg-3">{t("computer.escHint")}</span>
        </div>
      )}
      {req && (
        <Dialog open title={t("computer.askTitle")} onClose={() => answer(req, "deny")} width={420}>
          <p className="text-sm">{t("computer.ask", { agent: req.agent, app: req.app })}</p>
          <p className="text-2xs text-fg-3 mt-2">{t("computer.askHint")}</p>
          <div className="flex justify-end gap-2 mt-4">
            <Button variant="ghost" onClick={() => answer(req, "deny")}>
              {t("computer.deny")}
            </Button>
            <Button variant="secondary" onClick={() => answer(req, "hour")}>
              {t("computer.hour")}
            </Button>
            <Button variant="signal" onClick={() => answer(req, "allow")}>
              {t("computer.allow")}
            </Button>
          </div>
        </Dialog>
      )}
    </>
  );
}
