/**
 * Lift: o terminal sai do canvas e vira um painel centralizado em 100% de escala.
 * É o modo certo para trabalhar dentro do terminal (texto nítido, seleção precisa).
 * Duplo clique no header do nó eleva; duplo clique aqui (ou o X) devolve.
 */
import { useTranslation } from "react-i18next";
import { Minimize2 } from "lucide-react";
import { useApp } from "@/state/appStore";
import { useCanvas } from "@/state/canvasStore";
import { IconButton } from "@/design/ui";
import { TerminalSurface } from "./TerminalBody";
import { useTerminals } from "./sessions";

export const toggleLift = (id: string) =>
  useTerminals.setState((s) => ({ lifted: s.lifted === id ? null : id }));

export function LiftOverlay() {
  const { t } = useTranslation();
  const lifted = useTerminals((s) => s.lifted);
  const wsId = useApp((s) => s.activeWorkspaceId);
  const node = useCanvas((s) => (lifted && wsId ? s.canvases[wsId]?.doc.nodes[lifted] : undefined));
  if (!lifted || !wsId || !node?.term) return null;
  const close = () => useTerminals.setState({ lifted: null });

  return (
    <div className="fixed inset-0 z-40 grid place-items-center bg-[color-mix(in_srgb,var(--orch-bg)_70%,transparent)] backdrop-blur-sm" onPointerDown={(e) => e.target === e.currentTarget && close()}>
      <section
        role="region"
        aria-label={node.title}
        className="w-[min(1200px,88vw)] h-[84vh] flex flex-col rounded-xl bg-node border border-line shadow-lg overflow-hidden"
      >
        <header onDoubleClick={close} className="h-11 shrink-0 flex items-center gap-2.5 px-4 border-b border-line-soft select-none">
          <span className="size-2.5 rounded-[3px]" style={{ background: node.color ?? "var(--orch-accent)" }} />
          <span className="font-bold text-sm truncate flex-1">{node.title}</span>
          <IconButton size="sm" label={t("terminal.unlift")} onClick={close} tooltipSide="left">
            <Minimize2 size={15} />
          </IconButton>
        </header>
        <TerminalSurface id={node.id} wsId={wsId} node={node} autoFocus />
      </section>
    </div>
  );
}
