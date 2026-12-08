/** Diálogos de criar/editar workspace e Hub. Um único host controlado por um store. */
import { useState } from "react";
import { create } from "zustand";
import { useTranslation } from "react-i18next";
import { FolderOpen } from "lucide-react";
import type { CanvasBackground, Hub, Id, Workspace } from "@/core/model";
import { useApp } from "@/state/appStore";
import { invoke } from "@tauri-apps/api/core";
import i18n from "@/core/i18n";
import { Button, Dialog, Field, Input, Textarea, cx, toast } from "@/design/ui";
import { isTauri } from "@/core/storage";
import { ColorPicker, IconPicker } from "./IconColorPicker";

type Req = { kind: "workspace"; id?: Id } | { kind: "hub"; id?: Id } | null;
const useDialogs = create<{ req: Req }>()(() => ({ req: null }));

export const openWorkspaceDialog = (id?: Id) => useDialogs.setState({ req: { kind: "workspace", id } });
export const openHubDialog = (id?: Id) => useDialogs.setState({ req: { kind: "hub", id } });
const close = () => useDialogs.setState({ req: null });

/**
 * Escreve as instruções do workspace num bloco do ORCH dentro de CLAUDE.md e AGENTS.md do
 * projeto. O resto dos arquivos não é tocado; instruções vazias removem o bloco.
 */
export async function syncProjectInstructions(dir: string, content: string) {
  if (!isTauri || !dir.trim()) return;
  try {
    const written = await invoke<string[]>("project_sync_instructions", { dir, content });
    if (written.length) toast(i18n.t("workspaceDialog.synced", { files: written.map((p) => p.split(/[\\/]/).pop()).join(", ") }));
  } catch (e) {
    toast(`${i18n.t("workspaceDialog.syncFailed")}: ${String(e)}`);
  }
}

export function WorkspaceDialogsHost() {
  const req = useDialogs((s) => s.req);
  if (!req) return null;
  return req.kind === "workspace" ? <WorkspaceDialog id={req.id} /> : <HubDialog id={req.id} />;
}

function WorkspaceDialog({ id }: { id?: Id }) {
  const { t } = useTranslation();
  const existing = useApp((s) => s.workspaces.find((w) => w.id === id));
  const [form, setForm] = useState<Pick<Workspace, "name" | "icon" | "color" | "dir" | "agentInstructions" | "background" | "syncInstructions">>(
    () =>
      existing ?? { name: "", icon: "terminal-square", color: "#8F8F8F", dir: "", agentInstructions: "", background: "grid", syncInstructions: false },
  );
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }));

  const save = () => {
    const name = form.name.trim();
    if (!name) return;
    if (existing) useApp.getState().updateWorkspace(existing.id, { ...form, name });
    else useApp.getState().createWorkspace({ ...form, name });
    const changed = !existing || existing.agentInstructions !== form.agentInstructions || existing.dir !== form.dir || !existing.syncInstructions;
    if (form.syncInstructions && changed) void syncProjectInstructions(form.dir, form.agentInstructions);
    close();
  };

  const pickDir = async () => {
    const { open } = await import("@tauri-apps/plugin-dialog");
    const dir = await open({ directory: true, multiple: false, defaultPath: form.dir || undefined });
    if (typeof dir === "string") set("dir", dir);
  };

  return (
    <Dialog
      open
      title={existing ? t("workspaceDialog.editTitle") : t("workspaceDialog.newTitle")}
      onClose={close}
      width={560}
      footer={
        <>
          <Button onClick={close}>{t("common.cancel")}</Button>
          <Button variant="primary" onClick={save} disabled={!form.name.trim()}>
            {existing ? t("common.save") : t("common.create")}
          </Button>
        </>
      }
    >
      <Field label={t("workspaceDialog.name")}>
        {({ id }) => (
          <Input
            id={id}
            data-autofocus
            value={form.name}
            placeholder={t("workspaceDialog.namePlaceholder")}
            onChange={(e) => set("name", e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && save()}
          />
        )}
      </Field>
      <IconPicker value={form.icon} color={form.color} onChange={(v) => set("icon", v)} />
      <ColorPicker value={form.color} onChange={(v) => set("color", v)} />
      <Field label={t("workspaceDialog.dir")} hint={t("workspaceDialog.dirHint")}>
        {({ id, describedBy }) => (
          <div className="flex gap-2">
            <Input
              id={id}
              aria-describedby={describedBy}
              value={form.dir}
              placeholder={t("workspaceDialog.dirPlaceholder")}
              onChange={(e) => set("dir", e.target.value)}
            />
            {isTauri && (
              <Button onClick={() => void pickDir()}>
                <FolderOpen size={14} /> {t("common.choose")}
              </Button>
            )}
          </div>
        )}
      </Field>
      <fieldset>
        <legend className="text-xs font-semibold text-fg-2 tracking-wide mb-2">{t("workspaceDialog.background")}</legend>
        <div role="radiogroup" className="inline-flex p-0.5 rounded-md bg-bg border border-line">
          {(["grid", "plain", "transparent"] as CanvasBackground[]).map((b) => (
            <button
              key={b}
              type="button"
              role="radio"
              aria-checked={form.background === b}
              onClick={() => set("background", b)}
              className={cx(
                "h-7 px-3 rounded-sm text-xs",
                form.background === b ? "bg-surface-3 text-fg font-semibold" : "text-fg-3 hover:text-fg",
              )}
            >
              {t(`workspaceDialog.bg.${b}`)}
            </button>
          ))}
        </div>
      </fieldset>
      <Field label={t("workspaceDialog.instructions")} hint={t("workspaceDialog.instructionsHint")}>
        {({ id, describedBy }) => (
          <Textarea
            id={id}
            aria-describedby={describedBy}
            value={form.agentInstructions}
            onChange={(e) => set("agentInstructions", e.target.value)}
            className="font-mono text-xs"
          />
        )}
      </Field>
      <label className={cx("flex items-start gap-2.5 -mt-1", !form.dir.trim() && "opacity-60")}>
        <input
          type="checkbox"
          className="mt-0.5 accent-[var(--orch-accent)]"
          checked={!!form.syncInstructions}
          disabled={!form.dir.trim()}
          onChange={(e) => set("syncInstructions", e.target.checked)}
        />
        <span className="flex flex-col gap-0.5">
          <span className="text-sm">{t("workspaceDialog.sync")}</span>
          <span className="text-xs text-fg-3">{form.dir.trim() ? t("workspaceDialog.syncHint") : t("workspaceDialog.syncNeedsDir")}</span>
        </span>
      </label>
    </Dialog>
  );
}

function HubDialog({ id }: { id?: Id }) {
  const { t } = useTranslation();
  const existing = useApp((s) => s.hubs.find((h) => h.id === id));
  const [form, setForm] = useState<Omit<Hub, "id">>(() => existing ?? { name: "", icon: "briefcase", color: "#8F8F8F" });

  const save = () => {
    const name = form.name.trim();
    if (!name) return;
    if (existing) useApp.getState().updateHub(existing.id, { ...form, name });
    else useApp.getState().createHub({ ...form, name });
    close();
  };

  return (
    <Dialog
      open
      title={existing ? t("hubDialog.editTitle") : t("hubDialog.newTitle")}
      onClose={close}
      footer={
        <>
          <Button onClick={close}>{t("common.cancel")}</Button>
          <Button variant="primary" onClick={save} disabled={!form.name.trim()}>
            {existing ? t("common.save") : t("common.create")}
          </Button>
        </>
      }
    >
      <Field label={t("workspaceDialog.name")}>
        {({ id }) => (
          <Input
            id={id}
            data-autofocus
            value={form.name}
            placeholder={t("hubDialog.namePlaceholder")}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            onKeyDown={(e) => e.key === "Enter" && save()}
          />
        )}
      </Field>
      <IconPicker value={form.icon} color={form.color} onChange={(icon) => setForm({ ...form, icon })} />
      <ColorPicker value={form.color} onChange={(color) => setForm({ ...form, color })} />
    </Dialog>
  );
}
