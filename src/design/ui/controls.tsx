/** Controles básicos: Button, IconButton, Input, Textarea, Field, Badge, Kbd. */
import {
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type TextareaHTMLAttributes,
  forwardRef,
  useId,
} from "react";
import { cx } from "./cx";
import { Tooltip } from "./Tooltip";

type Variant = "primary" | "signal" | "secondary" | "ghost" | "danger";
type Size = "sm" | "md";

const VARIANT: Record<Variant, string> = {
  primary: "bg-accent text-on-accent hover:bg-accent-hover font-semibold",
  signal: "bg-signal text-on-signal hover:brightness-110 font-semibold",
  secondary: "bg-surface-2 text-fg border border-line hover:bg-surface-3",
  ghost: "text-fg-2 hover:bg-surface-2 hover:text-fg",
  danger: "bg-danger-soft text-danger border border-danger/40 hover:bg-danger hover:text-on-accent",
};

const SIZE: Record<Size, string> = {
  sm: "h-7 px-2.5 text-xs gap-1.5 rounded-sm",
  md: "h-9 px-3.5 text-sm gap-2 rounded-md",
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = "secondary", size = "md", className, type = "button", ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      className={cx(
        "inline-flex items-center justify-center whitespace-nowrap transition-colors select-none",
        "disabled:opacity-40 disabled:pointer-events-none",
        VARIANT[variant],
        SIZE[size],
        className,
      )}
      {...rest}
    />
  );
});

export interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** Obrigatório: é o nome acessível e o texto do tooltip. */
  label: string;
  shortcut?: string;
  active?: boolean;
  size?: "sm" | "md" | "lg";
  tooltipSide?: "top" | "bottom" | "right" | "left";
}

const ICON_SIZE = { sm: "size-7 rounded-sm", md: "size-8 rounded-md", lg: "size-10 rounded-md" };

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { label, shortcut, active, size = "md", tooltipSide = "bottom", className, type = "button", children, ...rest },
  ref,
) {
  return (
    <Tooltip label={label} shortcut={shortcut} side={tooltipSide}>
      <button
        ref={ref}
        type={type}
        aria-label={label}
        aria-pressed={active}
        className={cx(
          "inline-flex items-center justify-center transition-colors shrink-0",
          "disabled:opacity-35 disabled:pointer-events-none",
          active ? "bg-accent-soft text-accent" : "text-fg-2 hover:bg-surface-2 hover:text-fg",
          ICON_SIZE[size],
          className,
        )}
        {...rest}
      >
        {children}
      </button>
    </Tooltip>
  );
});

const FIELD =
  "w-full bg-bg text-fg placeholder:text-fg-3 border border-line rounded-md px-3 text-sm " +
  "focus:border-signal focus:outline-none focus-visible:outline-none focus:ring-2 focus:ring-signal-soft";

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function Input(
  { className, ...rest },
  ref,
) {
  return <input ref={ref} className={cx(FIELD, "h-9", className)} {...rest} />;
});

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(
  function Textarea({ className, ...rest }, ref) {
    return <textarea ref={ref} className={cx(FIELD, "py-2 min-h-20 resize-y leading-5", className)} {...rest} />;
  },
);

/** Rótulo + controle + dica, já ligados por id (acessibilidade). */
export function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: (ids: { id: string; describedBy?: string }) => ReactNode;
}) {
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-xs font-semibold text-fg-2 tracking-wide">
        {label}
      </label>
      {children({ id, describedBy: hintId })}
      {hint && (
        <span id={hintId} className="text-xs text-fg-3">
          {hint}
        </span>
      )}
    </div>
  );
}

type BadgeTone = "accent" | "signal" | "neutral" | "attention" | "danger";
const BADGE: Record<BadgeTone, string> = {
  accent: "bg-accent text-on-accent",
  signal: "bg-signal text-on-signal",
  neutral: "border border-line text-fg-2",
  attention: "bg-attention text-on-accent",
  danger: "bg-danger text-on-accent",
};

export function Badge({ tone = "neutral", children }: { tone?: BadgeTone; children: ReactNode }) {
  return (
    <span
      className={cx(
        "inline-flex items-center h-[18px] px-1.5 rounded-xs text-2xs font-semibold uppercase tracking-[0.08em]",
        BADGE[tone],
      )}
    >
      {children}
    </span>
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="inline-flex items-center h-5 px-1.5 rounded-xs border border-line bg-bg text-2xs text-fg-3 font-mono">
      {children}
    </kbd>
  );
}
