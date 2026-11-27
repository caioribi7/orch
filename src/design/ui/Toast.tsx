/** Avisos rápidos no canto da tela, opcionalmente com uma ação ("Desfazer"). */
import { create } from "zustand";
import { X } from "lucide-react";
import { useTranslation } from "react-i18next";

interface Toast {
  id: number;
  message: string;
  action?: { label: string; run: () => void };
}

const useToasts = create<{ toasts: Toast[] }>()(() => ({ toasts: [] }));
let seq = 0;

export function toast(message: string, action?: Toast["action"], ms = 5000) {
  const id = ++seq;
  useToasts.setState((s) => ({ toasts: [...s.toasts.slice(-3), { id, message, action }] }));
  setTimeout(() => dismiss(id), ms);
}

function dismiss(id: number) {
  useToasts.setState((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
}

export function ToastHost() {
  const toasts = useToasts((s) => s.toasts);
  const { t } = useTranslation();
  return (
    <div role="status" aria-live="polite" className="fixed bottom-5 left-1/2 -translate-x-1/2 z-[95] flex flex-col gap-2 items-center">
      {toasts.map((x) => (
        <div
          key={x.id}
          className="flex items-center gap-3 h-10 pl-4 pr-1.5 rounded-md bg-surface-3 border border-line shadow-pop text-sm"
        >
          <span>{x.message}</span>
          {x.action && (
            <button
              type="button"
              className="h-7 px-2.5 rounded-sm text-signal font-semibold hover:bg-signal-soft"
              onClick={() => {
                x.action!.run();
                dismiss(x.id);
              }}
            >
              {x.action.label}
            </button>
          )}
          <button
            type="button"
            aria-label={t("common.close")}
            className="size-7 inline-flex items-center justify-center rounded-sm text-fg-3 hover:text-fg"
            onClick={() => dismiss(x.id)}
          >
            <X size={14} />
          </button>
        </div>
      ))}
    </div>
  );
}
