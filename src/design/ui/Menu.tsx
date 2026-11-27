/**
 * Menu de contexto global.
 * Qualquer tela chama `openMenu({ x, y, items })`; um único <MenuHost/> desenha o menu.
 * Teclado: ↑/↓ navegam, Enter/Espaço escolhem, Esc fecha.
 */
import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import { create } from "zustand";
import { cx } from "./cx";

export type MenuItem =
  | {
      type?: "item";
      label: string;
      icon?: ReactNode;
      shortcut?: string;
      danger?: boolean;
      disabled?: boolean;
      checked?: boolean;
      onSelect: () => void;
    }
  | { type: "separator" }
  | { type: "label"; label: string };

interface MenuState {
  menu: { x: number; y: number; items: MenuItem[] } | null;
  open(m: { x: number; y: number; items: MenuItem[] }): void;
  close(): void;
}

export const useMenu = create<MenuState>()((set) => ({
  menu: null,
  open: (menu) => set({ menu }),
  close: () => set({ menu: null }),
}));

export const openMenu = (m: { x: number; y: number; items: MenuItem[] }) => useMenu.getState().open(m);

export function MenuHost() {
  const menu = useMenu((s) => s.menu);
  const close = useMenu((s) => s.close);
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const [active, setActive] = useState(-1);
  const restoreFocus = useRef<HTMLElement | null>(null);

  const items = menu?.items ?? [];
  const selectable = items
    .map((it, i) => ({ it, i }))
    .filter(({ it }) => (it.type ?? "item") === "item" && !("disabled" in it && it.disabled));

  // Mantém o menu dentro da janela.
  useLayoutEffect(() => {
    if (!menu || !ref.current) return;
    const r = ref.current.getBoundingClientRect();
    setPos({
      x: Math.min(menu.x, window.innerWidth - r.width - 8),
      y: Math.min(menu.y, window.innerHeight - r.height - 8),
    });
    restoreFocus.current = document.activeElement as HTMLElement | null;
    setActive(-1);
    ref.current.focus();
  }, [menu]);

  useEffect(() => {
    if (!menu) return;
    const onDown = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) close();
    };
    const onBlur = () => close();
    window.addEventListener("pointerdown", onDown, true);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("pointerdown", onDown, true);
      window.removeEventListener("blur", onBlur);
    };
  }, [menu, close]);

  if (!menu) return null;

  const choose = (idx: number) => {
    const it = items[idx];
    if (!it || (it.type ?? "item") !== "item") return;
    const item = it as Extract<MenuItem, { onSelect: () => void }>;
    if (item.disabled) return;
    close();
    restoreFocus.current?.focus?.();
    item.onSelect();
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    e.stopPropagation();
    const pos = selectable.findIndex((s) => s.i === active);
    if (e.key === "Escape") {
      e.preventDefault();
      close();
      restoreFocus.current?.focus?.();
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive(selectable[(pos + 1) % selectable.length]?.i ?? -1);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive(selectable[(pos - 1 + selectable.length) % selectable.length]?.i ?? -1);
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      if (active >= 0) choose(active);
    }
  };

  return (
    <div
      ref={ref}
      role="menu"
      tabIndex={-1}
      onKeyDown={onKeyDown}
      onContextMenu={(e) => e.preventDefault()}
      style={{ left: pos.x, top: pos.y }}
      className="fixed z-[100] min-w-52 max-w-80 py-1.5 rounded-md bg-surface border border-line shadow-pop outline-none"
    >
      {items.map((it, i) => {
        if (it.type === "separator") return <div key={i} role="separator" className="my-1.5 h-px bg-line-soft" />;
        if (it.type === "label")
          return (
            <div key={i} className="px-3 pt-1.5 pb-1 text-2xs uppercase tracking-[0.14em] text-fg-3">
              {it.label}
            </div>
          );
        return (
          <button
            key={i}
            type="button"
            role="menuitem"
            disabled={it.disabled}
            onPointerEnter={() => setActive(i)}
            onClick={() => choose(i)}
            className={cx(
              "w-full flex items-center gap-2.5 h-8 px-3 text-left text-sm outline-none",
              "disabled:opacity-40",
              i === active && (it.danger ? "bg-danger-soft" : "bg-surface-2"),
              it.danger ? "text-danger" : "text-fg",
            )}
          >
            <span className="w-4 flex justify-center text-fg-2 shrink-0">{it.checked ? "✓" : it.icon}</span>
            <span className="flex-1 truncate">{it.label}</span>
            {it.shortcut && <span className="text-xs text-fg-3">{it.shortcut}</span>}
          </button>
        );
      })}
    </div>
  );
}
