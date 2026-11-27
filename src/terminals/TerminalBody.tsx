/** Corpo do nó de terminal: o xterm (emprestado do registro) ou o Quick Start se ainda não configurado. */
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ChevronDown, ChevronUp, Maximize2, RotateCcw, X } from "lucide-react";
import type { CanvasNode, Id } from "@/core/model";
import { Button, IconButton } from "@/design/ui";
import { QuickStart } from "./QuickStart";
import { attach, clearSearch, detach, findInTerminal, focusTerminal, restart, useTerminals } from "./sessions";

export function TerminalBody({ node, wsId }: { node: CanvasNode; wsId: Id }) {
  const lifted = useTerminals((s) => s.lifted === node.id);
  if (!node.term) return <QuickStart node={node} wsId={wsId} />;
  if (lifted) return <LiftedPlaceholder />;
  return <TerminalSurface id={node.id} wsId={wsId} node={node} />;
}

function LiftedPlaceholder() {
  const { t } = useTranslation();
  return (
    <div className="flex-1 grid place-items-center text-fg-3 text-sm gap-2 p-4 text-center">
      <Maximize2 size={22} aria-hidden />
      {t("terminal.lifted")}
    </div>
  );
}

/** Área onde o xterm é montado. Usada no nó e no painel elevado (Lift). */
export function TerminalSurface({ id, wsId, node, autoFocus = false }: { id: Id; wsId: Id; node: CanvasNode; autoFocus?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const status = useTerminals((s) => s.status[id]);
  const cfg = node.term!;
  const { t } = useTranslation();

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    attach(id, wsId, cfg, el);
    if (autoFocus) focusTerminal(id);
    return () => detach(id, el);
    // A configuração só vale na criação; mudar exige reiniciar (botão/menu).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, wsId]);

  return (
    <div className="relative flex-1 min-h-0 rounded-b-lg overflow-hidden" style={{ background: "var(--orch-node)" }}>
      <div ref={ref} data-scrollable className="absolute inset-0 m-2 mr-1" />
      <SearchBar id={id} />
      {(status?.state === "exited" || status?.state === "error") && (
        <div className="absolute bottom-3 right-3 flex items-center gap-2 rounded-md bg-surface-2 border border-line px-2.5 py-1.5 shadow-sm">
          <span className="text-xs text-fg-2">
            {status.state === "exited" ? t("terminal.exited", { code: status.exitCode ?? "?" }) : t("terminal.failed")}
          </span>
          <Button size="sm" onClick={() => void restart(id)}>
            <RotateCcw size={13} /> {t("terminal.restart")}
          </Button>
        </div>
      )}
    </div>
  );
}

function SearchBar({ id }: { id: Id }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const on = (e: Event) => {
      if ((e as CustomEvent<Id>).detail !== id) return;
      setOpen(true);
      requestAnimationFrame(() => input.current?.select());
    };
    window.addEventListener("orch:term-search", on);
    return () => window.removeEventListener("orch:term-search", on);
  }, [id]);

  if (!open) return null;
  const close = () => {
    setOpen(false);
    clearSearch(id);
    focusTerminal(id);
  };
  return (
    <div
      className="absolute top-2 right-3 flex items-center gap-0.5 rounded-md bg-surface-2 border border-line p-1 shadow-md"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <input
        ref={input}
        value={q}
        aria-label={t("terminal.search")}
        placeholder={t("terminal.search")}
        onChange={(e) => {
          setQ(e.target.value);
          findInTerminal(id, e.target.value);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") findInTerminal(id, q, e.shiftKey);
          if (e.key === "Escape") close();
          e.stopPropagation();
        }}
        className="w-44 h-7 px-2 bg-bg border border-line rounded-sm text-xs focus:border-signal focus:outline-none"
      />
      <IconButton size="sm" label={t("terminal.prevMatch")} onClick={() => findInTerminal(id, q, true)}>
        <ChevronUp size={14} />
      </IconButton>
      <IconButton size="sm" label={t("terminal.nextMatch")} onClick={() => findInTerminal(id, q)}>
        <ChevronDown size={14} />
      </IconButton>
      <IconButton size="sm" label={t("common.close")} onClick={close}>
        <X size={14} />
      </IconButton>
    </div>
  );
}
