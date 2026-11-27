import { createElement } from "react";
import { resolveIcon } from "@/design/icons";
import { cx } from "@/design/ui";

/** Ícone de workspace/Hub: um ícone Lucide colorido sobre fundo suave, ou um emoji. */
export function WorkspaceIcon({
  icon,
  color,
  size = 28,
  dim = false,
}: {
  icon: string;
  color: string;
  size?: number;
  dim?: boolean;
}) {
  const Icon = resolveIcon(icon);
  return (
    <span
      aria-hidden
      className={cx("inline-flex items-center justify-center rounded-md shrink-0 transition-opacity", dim && "opacity-45")}
      style={{
        width: size,
        height: size,
        background: `color-mix(in srgb, ${color} 16%, transparent)`,
        color,
        fontSize: size * 0.55,
      }}
    >
      {Icon ? createElement(Icon, { size: Math.round(size * 0.56), strokeWidth: 2.2 }) : icon}
    </span>
  );
}
