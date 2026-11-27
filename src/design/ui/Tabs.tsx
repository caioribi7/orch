/** Abas acessíveis (padrão WAI-ARIA): ←/→ trocam de aba. */
import { type ReactNode, useId, useRef } from "react";
import { cx } from "./cx";

export function Tabs<T extends string>({
  value,
  onChange,
  tabs,
  children,
}: {
  value: T;
  onChange: (v: T) => void;
  tabs: { id: T; label: string }[];
  children: ReactNode;
}) {
  const base = useId();
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});
  const onKey = (e: React.KeyboardEvent, i: number) => {
    const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    const next = tabs[(i + d + tabs.length) % tabs.length]!;
    onChange(next.id);
    refs.current[next.id]?.focus();
  };
  return (
    <div className="flex flex-col gap-6">
      <div role="tablist" className="flex gap-1 border-b border-line-soft">
        {tabs.map((tab, i) => (
          <button
            key={tab.id}
            ref={(el) => {
              refs.current[tab.id] = el;
            }}
            role="tab"
            type="button"
            id={`${base}-${tab.id}`}
            aria-selected={value === tab.id}
            aria-controls={`${base}-panel`}
            tabIndex={value === tab.id ? 0 : -1}
            onClick={() => onChange(tab.id)}
            onKeyDown={(e) => onKey(e, i)}
            className={cx(
              "h-9 px-3 text-sm -mb-px border-b-2 transition-colors",
              value === tab.id ? "border-accent text-fg font-semibold" : "border-transparent text-fg-3 hover:text-fg",
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`${base}-panel`} aria-labelledby={`${base}-${value}`}>
        {children}
      </div>
    </div>
  );
}
