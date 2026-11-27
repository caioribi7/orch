/** Gerenciar papéis: os 5 prontos (só leitura) e os do usuário (criar, editar, apagar). */
import { useState } from "react";
import { create } from "zustand";
import { useTranslation } from "react-i18next";
import { Plus, Trash2 } from "lucide-react";
import { type Role, newId } from "@/core/model";
import { useApp } from "@/state/appStore";
import { Button, Dialog, Field, Input, Textarea, cx } from "@/design/ui";
import { ColorPicker } from "@/features/workspaces/IconColorPicker";
import { allRoles, isBuiltinRole } from "./roles";

const useRolesDialog = create<{ open: boolean }>()(() => ({ open: false }));
export const openRolesDialog = () => useRolesDialog.setState({ open: true });

export function RolesDialogHost() {
  const open = useRolesDialog((s) => s.open);
  return open ? <RolesDialog /> : null;
}

function RolesDialog() {
  const { t } = useTranslation();
  const custom = useApp((s) => s.roles);
  const roles = allRoles(custom);
  const [selId, setSelId] = useState<string>(roles[0]!.id);
  const [draft, setDraft] = useState<Role | null>(null);
  const close = () => useRolesDialog.setState({ open: false });

  const sel = draft ?? roles.find((r) => r.id === selId) ?? roles[0]!;
  const readOnly = isBuiltinRole(sel.id);

  const pick = (id: string) => {
    setDraft(null);
    setSelId(id);
  };
  const newRole = () => {
    const r: Role = { id: newId(), name: t("roles.newName"), color: "#3DDC97", instructions: "" };
    useApp.getState().saveRole(r);
    pick(r.id);
  };
  const edit = (patch: Partial<Role>) => setDraft({ ...sel, ...patch });
  const save = () => {
    if (draft && draft.name.trim()) useApp.getState().saveRole({ ...draft, name: draft.name.trim() });
    setDraft(null);
  };

  return (
    <Dialog
      open
      title={t("roles.title")}
      onClose={close}
      width={720}
      footer={
        <>
          <Button onClick={close}>{t("common.close")}</Button>
          {!readOnly && (
            <Button variant="primary" onClick={save} disabled={!draft}>
              {t("common.save")}
            </Button>
          )}
        </>
      }
    >
      <div className="grid grid-cols-[200px_1fr] gap-4 min-h-80">
        <div className="flex flex-col gap-1 border-r border-line-soft pr-3">
          {roles.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => pick(r.id)}
              aria-current={r.id === sel.id}
              className={cx(
                "h-8 px-2 rounded-md flex items-center gap-2 text-sm text-left",
                r.id === sel.id ? "bg-surface-3 text-fg" : "text-fg-2 hover:bg-surface-2",
              )}
            >
              <span className="size-2.5 rounded-full shrink-0" style={{ background: r.color }} />
              <span className="truncate flex-1">{r.name}</span>
              {isBuiltinRole(r.id) && <span className="text-2xs text-fg-3">{t("roles.builtinTag")}</span>}
            </button>
          ))}
          <Button size="sm" variant="ghost" onClick={newRole} className="mt-1 justify-start">
            <Plus size={14} /> {t("roles.new")}
          </Button>
        </div>
        <div className="flex flex-col gap-4">
          <Field label={t("roles.name")}>
            {({ id }) => <Input id={id} value={sel.name} disabled={readOnly} onChange={(e) => edit({ name: e.target.value })} />}
          </Field>
          {!readOnly && <ColorPicker value={sel.color} onChange={(color) => edit({ color })} />}
          <Field label={t("roles.instructions")} hint={readOnly ? t("roles.builtinHint") : t("roles.instructionsHint")}>
            {({ id, describedBy }) => (
              <Textarea
                id={id}
                aria-describedby={describedBy}
                value={sel.instructions}
                readOnly={readOnly}
                rows={9}
                onChange={(e) => edit({ instructions: e.target.value })}
                className="font-mono text-xs"
              />
            )}
          </Field>
          {!readOnly && (
            <div>
              <Button
                size="sm"
                variant="danger"
                onClick={() => {
                  useApp.getState().deleteRole(sel.id);
                  pick(roles[0]!.id);
                }}
              >
                <Trash2 size={13} /> {t("common.delete")}
              </Button>
            </div>
          )}
        </div>
      </div>
    </Dialog>
  );
}
