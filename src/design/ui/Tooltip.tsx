/**
 * Tooltip simples: aparece no hover (com atraso) e no foco do teclado.
 * O texto também está no aria-label do controle, então leitores de tela não dependem dele.
 */
import type { ReactNode } from "react";
import { cx } from "./cx";
import { Kbd } from "./controls";

const SIDE = {
  bottom: "top-full left-1/2 -translate-x-1/2 mt-2",
  top: "bottom-full left-1/2 -translate-x-1/2 mb-2",
  right: "left-full top-1/2 -translate-y-1/2 ml-2",
  left: "right-full top-1/2 -translate-y-1/2 mr-2",
};

export function Tooltip({
  label,
  shortcut,
  side = "bottom",
  children,
}: {
  label: string;
  shortcut?: string;
  side?: keyof typeof SIDE;
  children: ReactNode;
}) {
  return (
    <span className="relative inline-flex group/tt">
      {children}
      <span
        role="presentation"
        className={cx(
          "pointer-events-none absolute z-50 whitespace-nowrap flex items-center gap-2",
          "rounded-sm bg-surface-3 text-fg text-xs px-2 py-1 shadow-sm border border-line",
          "opacity-0 transition-opacity duration-100",
          "group-hover/tt:opacity-100 group-hover/tt:delay-500 group-has-[:focus-visible]/tt:opacity-100",
          SIDE[side],
        )}
      >
        {label}
        {shortcut && <Kbd>{shortcut}</Kbd>}
      </span>
    </span>
  );
}
