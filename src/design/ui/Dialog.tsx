/**
 * Diálogo modal acessível: foco vai para dentro ao abrir, Tab fica preso nele,
 * Esc fecha e o foco volta para onde estava.
 * Também exporta `confirmDialog()`, uma versão com Promise de window.confirm.
 */
import { type ReactNode, useEffect, useId, useRef } from "react";
import { create } from "zustand";
import { useTranslation } from "react-i18next";
import { Button } from "./controls";

const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])';

export function Dialog({
  open,
  title,
  onClose,
  children,
  footer,
  width = 520,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  width?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const titleId = useId();

  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const el = ref.current;
    const first = el?.querySelector<HTMLElement>("[data-autofocus]") ?? el?.querySelector<HTMLElement>(FOCUSABLE);
    first?.focus();
    return () => prev?.focus?.();
  }, [open]);

  if (!open) return null;

  const onKeyDown = (e: React.KeyboardEvent) => {
    e.stopPropagation(); // atalhos do canvas não disparam com o diálogo aberto
    if (e.key === "Escape") {
      e.preventDefault();
      onClose();
    } else if (e.key === "Tab" && ref.current) {
      const f = Array.from(ref.current.querySelectorAll<HTMLElement>(FOCUSABLE));
      if (f.length === 0) return;
      const first = f[0]!;
      const last = f[f.length - 1]!;
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
  };

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center bg-black/50 backdrop-blur-[2px] p-6"
      onPointerDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onKeyDown={onKeyDown}
        style={{ width }}
        className="max-w-full max-h-full flex flex-col rounded-lg bg-surface border border-line shadow-pop"
      >
        <h2 id={titleId} className="px-5 pt-5 pb-3 text-lg font-bold tracking-tight">
          {title}
        </h2>
        <div className="px-5 pb-5 overflow-y-auto flex flex-col gap-4">{children}</div>
        {footer && <div className="flex justify-end gap-2 px-5 py-3.5 border-t border-line-soft">{footer}</div>}
      </div>
    </div>
  );
}

// ---------- prompt (pedir um texto) ----------

interface PromptState {
  req: { label: string; initial: string; resolve: (v: string | null) => void } | null;
}
const usePrompt = create<PromptState>()(() => ({ req: null }));

export function promptDialog(label: string, initial = ""): Promise<string | null> {
  return new Promise((resolve) => usePrompt.setState({ req: { label, initial, resolve } }));
}

export function PromptHost() {
  const req = usePrompt((s) => s.req);
  const { t } = useTranslation();
  const inputRef = useRef<HTMLInputElement>(null);
  const done = (v: string | null) => {
    req?.resolve(v);
    usePrompt.setState({ req: null });
  };
  return (
    <Dialog
      open={!!req}
      title={req?.label ?? ""}
      onClose={() => done(null)}
      width={420}
      footer={
        <>
          <Button onClick={() => done(null)}>{t("common.cancel")}</Button>
          <Button variant="primary" onClick={() => done(inputRef.current?.value ?? "")}>
            {t("common.save")}
          </Button>
        </>
      }
    >
      <input
        key={req?.initial}
        ref={inputRef}
        data-autofocus
        aria-label={req?.label}
        defaultValue={req?.initial}
        onFocus={(e) => e.currentTarget.select()}
        onKeyDown={(e) => e.key === "Enter" && done(e.currentTarget.value)}
        className="w-full h-9 bg-bg text-fg border border-line rounded-md px-3 text-sm focus:border-signal focus:outline-none"
      />
    </Dialog>
  );
}

// ---------- confirmação ----------

interface ConfirmState {
  req: { message: string; danger: boolean; confirmLabel?: string; resolve: (ok: boolean) => void } | null;
}
const useConfirm = create<ConfirmState>()(() => ({ req: null }));

export function confirmDialog(message: string, opts: { danger?: boolean; confirmLabel?: string } = {}): Promise<boolean> {
  return new Promise((resolve) =>
    useConfirm.setState({ req: { message, danger: opts.danger ?? false, confirmLabel: opts.confirmLabel, resolve } }),
  );
}

export function ConfirmHost() {
  const req = useConfirm((s) => s.req);
  const { t } = useTranslation();
  const done = (ok: boolean) => {
    req?.resolve(ok);
    useConfirm.setState({ req: null });
  };
  return (
    <Dialog
      open={!!req}
      title={req?.confirmLabel ?? t("common.delete")}
      onClose={() => done(false)}
      width={440}
      footer={
        <>
          <Button onClick={() => done(false)}>{t("common.cancel")}</Button>
          <Button data-autofocus variant={req?.danger ? "danger" : "primary"} onClick={() => done(true)}>
            {req?.confirmLabel ?? t("common.delete")}
          </Button>
        </>
      }
    >
      <p className="text-sm text-fg-2 leading-6">{req?.message}</p>
    </Dialog>
  );
}
