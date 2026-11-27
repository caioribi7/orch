/** Seletor de ícone (40 ícones + emoji) e de cor, usado nos diálogos de workspace e Hub. */
import { useTranslation } from "react-i18next";
import { WORKSPACE_ICONS } from "@/design/icons";
import { ACCENT_CHOICES } from "@/core/migrations";
import { cx } from "@/design/ui";

export function IconPicker({ value, color, onChange }: { value: string; color: string; onChange: (v: string) => void }) {
  const { t } = useTranslation();
  const isEmoji = !(value in WORKSPACE_ICONS);
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="text-xs font-semibold text-fg-2 tracking-wide mb-1.5">{t("workspaceDialog.icon")}</legend>
      <div role="radiogroup" aria-label={t("workspaceDialog.icon")} className="grid grid-cols-10 gap-1">
        {Object.entries(WORKSPACE_ICONS).map(([name, Icon]) => (
          <button
            key={name}
            type="button"
            role="radio"
            aria-checked={value === name}
            aria-label={name}
            onClick={() => onChange(name)}
            className={cx(
              "aspect-square rounded-sm inline-flex items-center justify-center transition-colors",
              value === name ? "bg-surface-3 ring-1 ring-inset" : "text-fg-3 hover:bg-surface-2 hover:text-fg",
            )}
            style={value === name ? { color, ["--tw-ring-color" as string]: color } : undefined}
          >
            <Icon size={16} />
          </button>
        ))}
      </div>
      <label className="flex items-center gap-2 text-xs text-fg-3">
        {t("workspaceDialog.emoji")}
        <input
          value={isEmoji ? value : ""}
          maxLength={4}
          onChange={(e) => e.target.value && onChange(e.target.value)}
          className="w-14 h-8 text-center bg-bg border border-line rounded-sm text-base focus:border-signal focus:outline-none"
          aria-label={t("workspaceDialog.emoji")}
        />
      </label>
    </fieldset>
  );
}

export function ColorPicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const { t } = useTranslation();
  return (
    <fieldset>
      <legend className="text-xs font-semibold text-fg-2 tracking-wide mb-2">{t("workspaceDialog.color")}</legend>
      <div role="radiogroup" aria-label={t("workspaceDialog.color")} className="flex items-center gap-2">
        {ACCENT_CHOICES.map((c) => (
          <button
            key={c}
            type="button"
            role="radio"
            aria-checked={value.toLowerCase() === c.toLowerCase()}
            aria-label={c}
            onClick={() => onChange(c)}
            className={cx(
              "size-7 rounded-full border-2 transition-transform",
              value.toLowerCase() === c.toLowerCase() ? "border-fg scale-110" : "border-transparent hover:scale-105",
            )}
            style={{ background: c }}
          />
        ))}
        <input
          type="color"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-label={t("workspaceDialog.color")}
          className="size-7 rounded-full bg-transparent cursor-pointer"
        />
      </div>
    </fieldset>
  );
}
