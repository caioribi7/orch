/** Diálogos de criar/editar workspace e Hub. Um único host controlado por um store. */
import { useState } from "react";
import { create } from "zustand";
import { useTranslation } from "react-i18next";
import { FolderOpen } from "lucide-react";
import type { CanvasBackground, Hub, Id, Workspace } from "@/core/model";
import { useApp } from "@/state/appStore";
import { Button, Dialog, Field, Input, Textarea, cx } from "@/design/ui";
import { isTauri } from "@/core/storage";
import { ColorPicker, IconPicker } from "./IconColorPicker";

type Req = { kind: "workspace"; id?: Id } | { kind: "hub"; id?: Id } | null;
const useDialogs = create<{ req: Req }>()(() => ({ req: null }));

export const openWorkspaceDialog = (id?: Id) => useDialogs.setState({ req: { kind: "workspace", id } });
export const openHubDialog = (id?: Id) => useDialogs.setState({ req: { kind: "hub", id } });
const close = () => useDialogs.setState({ req: null });

export function WorkspaceDialogsHost() {
  const req = useDialogs((s) => s.req);
  if (!req) return null;
  return req.kind === "workspace" ? <WorkspaceDialog id={req.id} /> : <HubDialog id={req.id} />;
}

function WorkspaceDialog({ id }: { id?: Id }) {
  const { t } = useTranslation();
  const existing = useApp((s) => s.workspaces.find((w) => w.id === id));
  const [form, setForm] = useState<Pick<Workspace, "name" | "icon" | "color" | "dir" | "agentInstructions" | "background">>(
    () =>
      existing ?? { name: "", icon: "terminal-square", color: "#2EE6FF", dir: "", agentInstructions: "", background: "grid" },
  );
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }));

  const save = () => {
    const name = form.name.trim();
    if (!name) return;
    if (existing) useApp.getState().updateWorkspace(existing.id, { ...form, name });
    else useApp.getState().createWorkspace({ ...form, name });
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
    </Dialog>
  );
}

function HubDialog({ id }: { id?: Id }) {
  const { t } = useTranslation();
  const existing = useApp((s) => s.hubs.find((h) => h.id === id));
  const [form, setForm] = useState<Omit<Hub, "id">>(() => existing ?? { name: "", icon: "briefcase", color: "#FF3EA5" });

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
