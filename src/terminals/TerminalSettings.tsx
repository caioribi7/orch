/**
 * "Configurar terminal": aparência (tema, fonte, padding, scrollback) e processo
 * (comando, diretório, ambiente, tmux, papel). Aparência aplica na hora; mudanças de processo
 * pedem reiniciar o terminal.
 */
import { useState } from "react";
import { create } from "zustand";
import { useTranslation } from "react-i18next";
import { FolderOpen } from "lucide-react";
import i18n from "@/core/i18n";
import type { EnvKind, Id, TerminalConfig } from "@/core/model";
import { isTauri } from "@/core/storage";
import { useApp } from "@/state/appStore";
import { useCanvas } from "@/state/canvasStore";
import { updateNodes } from "@/canvas/ops";
import { Button, Dialog, cx, toast } from "@/design/ui";
import { allRoles } from "./roles";
import { DEFAULT_SCROLLBACK, applyAppearance, isWindowsHost, refreshTerminalThemes, restart } from "./sessions";
import { BUILTIN_SCHEMES, type TermScheme } from "./themes";
import { importThemesFrom, useThemes } from "./themeStore";

const useTermSettings = create<{ target: { wsId: Id; id: Id } | null }>()(() => ({ target: null }));
export const openTerminalSettings = (wsId: Id, id: Id) => useTermSettings.setState({ target: { wsId, id } });

export function TerminalSettingsHost() {
  const target = useTermSettings((s) => s.target);
  return target ? <TerminalSettings key={target.id} {...target} /> : null;
}

const ENVS: EnvKind[] = ["local", "wsl", "ssh", "docker"];
const FONTS = ["JetBrains Mono", "Cascadia Code", "Cascadia Mono", "Fira Code", "Consolas", "Menlo", "SF Mono", "Hack", "Iosevka", "Source Code Pro", "Ubuntu Mono"];
/** Campos que só valem num processo novo. */
const PROCESS_KEYS: (keyof TerminalConfig)[] = ["command", "cwd", "env", "persist", "roleId", "lead", "prompt", "accountId"];

const inputCls = "h-8 px-2.5 bg-bg border border-line rounded-md text-xs focus:border-signal focus:outline-none";

export async function pickAndImportThemes() {
  if (!isTauri) return;
  const { open } = await import("@tauri-apps/plugin-dialog");
  const dir = await open({ directory: true, title: "iTerm2 / Ghostty" });
  if (typeof dir !== "string") return;
  try {
    const n = await importThemesFrom(dir);
    toast(n ? i18n.t("terminal.settings.imported", { count: n }) : i18n.t("terminal.settings.importNone"));
    refreshTerminalThemes();
  } catch (e) {
    toast(String(e));
  }
}

function SchemeOptions({ imported }: { imported: TermScheme[] }) {
  const { t } = useTranslation();
  return (
    <>
      <optgroup label={t("terminal.settings.dark")}>
        {BUILTIN_SCHEMES.filter((s) => s.dark).map((s) => (
          <option key={s.id} value={s.id}>{s.name}</option>
        ))}
      </optgroup>
      <optgroup label={t("terminal.settings.light")}>
        {BUILTIN_SCHEMES.filter((s) => !s.dark).map((s) => (
          <option key={s.id} value={s.id}>{s.name}</option>
        ))}
      </optgroup>
      {imported.length > 0 && (
        <optgroup label={t("terminal.settings.importedGroup")}>
          {imported.map((s) => (
            <option key={s.id} value={s.id}>{s.name}</option>
          ))}
        </optgroup>
      )}
    </>
  );
}

function Swatches({ scheme }: { scheme?: TermScheme }) {
  if (!scheme) return null;
  const th = scheme.theme;
  const cols = [th.red, th.green, th.yellow, th.blue, th.magenta, th.cyan];
  return (
    <div className="flex items-center gap-1 h-8 px-2 rounded-md border border-line font-mono text-xs" style={{ background: th.background, color: th.foreground }} aria-hidden>
      <span className="mr-1">$</span>
      {cols.map((c, i) => (
        <span key={i} className="size-3 rounded-[3px]" style={{ background: c }} />
      ))}
    </div>
  );
}

function TerminalSettings({ wsId, id }: { wsId: Id; id: Id }) {
  const { t } = useTranslation();
  const node = useCanvas((s) => s.canvases[wsId]?.doc.nodes[id]);
  const ws = useApp((s) => s.workspaces.find((w) => w.id === wsId));
  const ui = useApp((s) => s.ui);
  const customRoles = useApp((s) => s.roles);
  const accounts = useApp((s) => s.accounts);
  const imported = useThemes((s) => s.imported);
  const [cfg, setCfg] = useState<TerminalConfig | undefined>(node?.term);
  const [title, setTitle] = useState(node?.title ?? "");
  const close = () => useTermSettings.setState({ target: null });
  if (!node?.term || !cfg) return null;

  const set = (patch: Partial<TerminalConfig>) => setCfg({ ...cfg, ...patch });
  const orig = node.term;
  const needsRestart = PROCESS_KEYS.some((k) => JSON.stringify(orig[k]) !== JSON.stringify(cfg[k]));
  const tmuxBlocked = cfg.env.kind === "local" && isWindowsHost;
  const all = [...BUILTIN_SCHEMES, ...imported];
  const effective = !cfg.theme || cfg.theme === "system" ? undefined : all.find((s) => s.id === cfg.theme);

  const save = () => {
    const c = useCanvas.getState().canvases[wsId];
    if (!c) return;
    const clean: TerminalConfig = { ...cfg, command: cfg.command.trim(), cwd: cfg.cwd.trim(), env: { ...cfg.env, target: cfg.env.target.trim() } };
    useCanvas.getState().commit(wsId, updateNodes(c.doc, [id], (n) => ({ ...n, title: title.trim() || n.title, term: clean })));
    if (needsRestart) void restart(id);
    else applyAppearance(id);
    close();
  };

  return (
    <Dialog
      open
      title={t("terminal.settings.title")}
      onClose={close}
      width={640}
      footer={
        <>
          <Button onClick={close}>{t("common.cancel")}</Button>
          <Button variant="primary" onClick={save}>
            {needsRestart ? t("terminal.settings.applyRestart") : t("common.save")}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-5 text-sm max-h-[64vh] overflow-y-auto pr-1">
        <label className="flex flex-col gap-1.5">
          <span className="text-2xs uppercase tracking-wider text-fg-3">{t("terminal.settings.name")}</span>
          <input data-autofocus value={title} onChange={(e) => setTitle(e.target.value)} className={inputCls} />
        </label>

        <section className="flex flex-col gap-3">
          <h3 className="text-xs font-semibold text-fg-2">{t("terminal.settings.appearance")}</h3>
          <div className="grid grid-cols-[1fr_auto] gap-2 items-end">
            <label className="flex flex-col gap-1.5">
              <span className="text-2xs uppercase tracking-wider text-fg-3">{t("terminal.settings.theme")}</span>
              <select value={cfg.theme ?? "system"} onChange={(e) => set({ theme: e.target.value })} className={inputCls}>
                <option value="system">{t("terminal.settings.system")}</option>
                <SchemeOptions imported={imported} />
              </select>
            </label>
            <Swatches scheme={effective ?? all.find((s) => s.id === (document.documentElement.dataset.theme === "light" ? ui.termLight : ui.termDark))} />
          </div>
          {(!cfg.theme || cfg.theme === "system") && (
            <div className="grid grid-cols-2 gap-2">
              <label className="flex flex-col gap-1.5">
                <span className="text-2xs uppercase tracking-wider text-fg-3">{t("terminal.settings.pairDark")}</span>
                <select
                  value={ui.termDark}
                  onChange={(e) => {
                    useApp.getState().setUi({ termDark: e.target.value });
                    requestAnimationFrame(refreshTerminalThemes);
                  }}
                  className={inputCls}
                >
                  <SchemeOptions imported={imported} />
                </select>
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="text-2xs uppercase tracking-wider text-fg-3">{t("terminal.settings.pairLight")}</span>
                <select
                  value={ui.termLight}
                  onChange={(e) => {
                    useApp.getState().setUi({ termLight: e.target.value });
                    requestAnimationFrame(refreshTerminalThemes);
                  }}
                  className={inputCls}
                >
                  <SchemeOptions imported={imported} />
                </select>
              </label>
            </div>
          )}
          <div>
            <Button size="sm" variant="ghost" onClick={() => void pickAndImportThemes()} disabled={!isTauri}>
              <FolderOpen size={13} /> {t("terminal.settings.import")}
            </Button>
          </div>
          <div className="grid grid-cols-[2fr_1fr_1fr_1fr] gap-2">
            <label className="flex flex-col gap-1.5">
              <span className="text-2xs uppercase tracking-wider text-fg-3">{t("terminal.settings.font")}</span>
              <input list="orch-fonts" value={cfg.fontFamily ?? ""} placeholder="JetBrains Mono" onChange={(e) => set({ fontFamily: e.target.value })} className={inputCls} />
              <datalist id="orch-fonts">
                {FONTS.map((f) => (
                  <option key={f} value={f} />
                ))}
              </datalist>
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-2xs uppercase tracking-wider text-fg-3">{t("terminal.settings.size")}</span>
              <input type="number" min={8} max={28} value={cfg.fontSize} onChange={(e) => set({ fontSize: Math.min(28, Math.max(8, Number(e.target.value) || 13)) })} className={inputCls} />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-2xs uppercase tracking-wider text-fg-3">{t("terminal.settings.padding")}</span>
              <input type="number" min={0} max={32} value={cfg.padding ?? 8} onChange={(e) => set({ padding: Math.min(32, Math.max(0, Number(e.target.value) || 0)) })} className={inputCls} />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-2xs uppercase tracking-wider text-fg-3">{t("terminal.settings.scrollback")}</span>
              <input
                type="number"
                min={500}
                max={200000}
                step={500}
                value={cfg.scrollback ?? DEFAULT_SCROLLBACK}
                onChange={(e) => set({ scrollback: Math.min(200_000, Math.max(500, Number(e.target.value) || DEFAULT_SCROLLBACK)) })}
                className={inputCls}
              />
            </label>
          </div>
        </section>

        <section className="flex flex-col gap-3">
          <h3 className="text-xs font-semibold text-fg-2">{t("terminal.settings.process")}</h3>
          <label className="flex flex-col gap-1.5">
            <span className="text-2xs uppercase tracking-wider text-fg-3">{t("terminal.qs.command")}</span>
            <input value={cfg.command} placeholder={t("terminal.settings.commandEmpty")} onChange={(e) => set({ command: e.target.value })} className={cx(inputCls, "font-mono")} />
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className="flex flex-col gap-1.5">
              <span className="text-2xs uppercase tracking-wider text-fg-3">{t("terminal.qs.env")}</span>
              <select value={cfg.env.kind} onChange={(e) => set({ env: { ...cfg.env, kind: e.target.value as EnvKind } })} className={inputCls}>
                {ENVS.map((k) => (
                  <option key={k} value={k}>{t(`terminal.env.${k}`)}</option>
                ))}
              </select>
            </label>
            {cfg.env.kind !== "local" ? (
              <label className="flex flex-col gap-1.5">
                <span className="text-2xs uppercase tracking-wider text-fg-3">{t(`terminal.target.${cfg.env.kind}`)}</span>
                <input value={cfg.env.target} placeholder={t(`terminal.targetPlaceholder.${cfg.env.kind}`)} onChange={(e) => set({ env: { ...cfg.env, target: e.target.value } })} className={cx(inputCls, "font-mono")} />
              </label>
            ) : (
              <div />
            )}
            <label className="flex flex-col gap-1.5 col-span-2">
              <span className="text-2xs uppercase tracking-wider text-fg-3">{t("terminal.qs.cwd")}</span>
              <input value={cfg.cwd} placeholder={ws?.dir || t("terminal.qs.cwdPlaceholder")} onChange={(e) => set({ cwd: e.target.value })} className={cx(inputCls, "font-mono")} />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-2xs uppercase tracking-wider text-fg-3">{t("terminal.qs.role")}</span>
              <select value={cfg.roleId ?? ""} onChange={(e) => set({ roleId: e.target.value || undefined })} className={inputCls}>
                <option value="">{t("terminal.qs.noRole")}</option>
                {allRoles(customRoles).map((r) => (
                  <option key={r.id} value={r.id}>{r.name}</option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-2xs uppercase tracking-wider text-fg-3">{t("settings.account")}</span>
              <select value={cfg.accountId ?? ""} onChange={(e) => set({ accountId: e.target.value || undefined })} className={inputCls}>
                <option value="">{t("settings.defaultAccount")}</option>
                {(accounts ?? []).filter((a) => a.agent === cfg.preset).map((a) => (
                  <option key={a.id} value={a.id}>{a.name}</option>
                ))}
              </select>
            </label>
          </div>
          <label className={cx("flex items-start gap-2.5", tmuxBlocked && "opacity-60")}>
            <input type="checkbox" className="mt-0.5 accent-[var(--orch-accent)]" checked={!!cfg.persist} disabled={tmuxBlocked} onChange={(e) => set({ persist: e.target.checked })} />
            <span className="flex flex-col gap-0.5">
              <span className="text-sm">{t("terminal.settings.persist")}</span>
              <span className="text-xs text-fg-3">{tmuxBlocked ? t("terminal.notice.tmuxWindows") : t("terminal.settings.persistHint")}</span>
            </span>
          </label>
          <label className="flex items-start gap-2.5">
            <input type="checkbox" className="mt-0.5 accent-[var(--orch-accent)]" checked={!!cfg.lead} onChange={(e) => set({ lead: e.target.checked || undefined })} />
            <span className="flex flex-col gap-0.5">
              <span className="text-sm">{t("lead.checkbox")}</span>
              <span className="text-xs text-fg-3">{t("lead.hint")}</span>
            </span>
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-2xs uppercase tracking-wider text-fg-3">{t("lead.prompt")}</span>
            <textarea
              value={cfg.prompt ?? ""}
              rows={3}
              placeholder={t("lead.promptPlaceholder")}
              onChange={(e) => set({ prompt: e.target.value || undefined })}
              className={cx(inputCls, "h-auto py-1.5 font-mono text-xs resize-y")}
            />
          </label>
          {needsRestart && <p className="text-xs text-attention">{t("terminal.settings.restartHint")}</p>}
        </section>
      </div>
    </Dialog>
  );
}
