/** Gerenciar papéis: os 5 prontos (só leitura) e os do usuário (criar, editar, apagar). */
import { useState } from "react";
import { create } from "zustand";
import { useTranslation } from "react-i18next";
import { invoke } from "@tauri-apps/api/core";
import { Download, Plus, Search, Trash2 } from "lucide-react";
import i18n from "@/core/i18n";
import { type Id, type Role, newId } from "@/core/model";
import { isTauri } from "@/core/storage";
import { useApp } from "@/state/appStore";
import { Button, Dialog, Field, Input, Textarea, cx, toast } from "@/design/ui";
import { ColorPicker } from "@/features/workspaces/IconColorPicker";
import { allRoles, isBuiltinRole, parseRoleJson, roleAgent, setRoleAgent } from "./roles";
import { PRESETS } from "./presets";

const useRolesDialog = create<{ open: boolean }>()(() => ({ open: false }));
export const openRolesDialog = () => useRolesDialog.setState({ open: true });

export function RolesDialogHost() {
  const open = useRolesDialog((s) => s.open);
  return open ? <RolesDialog /> : null;
}

const activeDir = () => {
  const s = useApp.getState();
  return s.workspaces.find((w) => w.id === s.activeWorkspaceId)?.dir.trim() ?? "";
};

/** Grava o papel em <projeto>/.orch/roles/<nome>.role.json (para versionar junto com o código). */
async function exportRole(r: Role) {
  const dir = activeDir();
  if (!dir) return toast(i18n.t("roles.needsDir"));
  const json = JSON.stringify({ orch: 1, name: r.name, color: r.color, instructions: r.instructions }, null, 2) + "\n";
  try {
    const path = await invoke<string>("project_export_role", { dir, name: r.name, json });
    toast(i18n.t("roles.exported", { path }));
  } catch (e) {
    toast(String(e));
  }
}

/** Procura role.json no projeto do workspace ativo e importa os que ainda não existem (pelo nome). */
async function discoverRoles(): Promise<Id | null> {
  const dir = activeDir();
  if (!dir) {
    toast(i18n.t("roles.needsDir"));
    return null;
  }
  try {
    const files = await invoke<[string, string][]>("project_scan_roles", { dir });
    const known = new Set(allRoles(useApp.getState().roles).map((r) => r.name.toLowerCase()));
    let first: Id | null = null;
    let n = 0;
    for (const [, text] of files) {
      const r = parseRoleJson(text);
      if (!r || known.has(r.name.toLowerCase())) continue;
      const role: Role = { id: newId(), ...r };
      useApp.getState().saveRole(role);
      known.add(r.name.toLowerCase());
      first ??= role.id;
      n++;
    }
    toast(n ? i18n.t("roles.discovered", { count: n }) : i18n.t("roles.discoveredNone", { count: files.length }));
    return first;
  } catch (e) {
    toast(String(e));
    return null;
  }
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
          {isTauri && (
            <Button size="sm" variant="ghost" className="justify-start" onClick={() => void discoverRoles().then((id) => id && pick(id))}>
              <Search size={14} /> {t("roles.discover")}
            </Button>
          )}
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
          <label className="flex flex-col gap-1.5">
            <span className="text-2xs uppercase tracking-wider text-fg-3">{t("roles.agent")}</span>
            <select
              value={roleAgent(sel.id) ?? ""}
              onChange={(e) => setRoleAgent(sel.id, e.target.value || undefined)}
              className="h-9 px-2.5 rounded-md bg-bg border border-line text-sm focus:border-signal focus:outline-none"
            >
              <option value="">{t("roles.agentAny")}</option>
              {PRESETS.filter((p) => p.command).map((p) => (
                <option key={p.id} value={p.id}>{p.label}</option>
              ))}
            </select>
            <span className="text-xs text-fg-3">{t("roles.agentHint")}</span>
          </label>
          <div className="flex gap-2">
            {isTauri && (
              <Button size="sm" onClick={() => void exportRole(sel)}>
                <Download size={13} /> {t("roles.export")}
              </Button>
            )}
            {!readOnly && (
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
            )}
          </div>
        </div>
      </div>
    </Dialog>
  );
}
