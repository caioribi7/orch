/**
 * Configurações (Ctrl+,): Geral, Atalhos (remapear), Contas, Digest, Backup e Sobre.
 * Tudo fica em ~/.orch/state.json (legível); backups são cópias da pasta ~/.orch.
 */
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { create } from "zustand";
import { Bug, RotateCcw, Trash2 } from "lucide-react";
import type { Locale, ThemePref, UiPrefs } from "@/core/model";
import { SHORTCUTS, type ShortcutId, eventToCombo, formatCombo, keysFor, setShortcutOverrides } from "@/core/shortcuts";
import { isTauri, storageRoot } from "@/core/storage";
import { setLocale } from "@/core/i18n";
import { Button, Dialog, Kbd, Tabs, cx, confirmDialog } from "@/design/ui";
import { ACCENT_PRESETS, DEFAULT_ACCENT, accentColor, isCustomAccent } from "@/design/accent";
import { useResolvedTheme } from "@/app/theme";
import { toast } from "@/design/ui/Toast";
import { useApp } from "@/state/appStore";
import { fileOp, join, listDir, type Entry } from "@/code/git";
import { ACCOUNT_ENV, createAccount, removeAccount, updateAccount, usageCounts } from "./accounts";
import { DIGEST_DEFAULT, llm } from "./Digest";
import { checkForUpdate, installUpdate, useUpdates } from "./updates";

type Tab = "general" | "shortcuts" | "accounts" | "digest" | "backup" | "about";
export const APP_VERSION = "1.2.2";
export const REPO_URL = "https://github.com/caioribi7/orch";

export const useSettings = create<{ tab: Tab | null }>()(() => ({ tab: null }));
export const openSettings = (tab: Tab = "general") => useSettings.setState({ tab });

/** Aplica os atalhos salvos no registro central (no início e a cada mudança). */
export function applyShortcutPrefs() {
  setShortcutOverrides((useApp.getState().ui.shortcuts ?? {}) as Partial<Record<ShortcutId, string[]>>);
  return useApp.subscribe((s, p) => s.ui.shortcuts !== p.ui.shortcuts && setShortcutOverrides((s.ui.shortcuts ?? {}) as Partial<Record<ShortcutId, string[]>>));
}

export function SettingsHost() {
  const tab = useSettings((s) => s.tab);
  return tab ? <SettingsDialog tab={tab} /> : null;
}

const setUi = (p: Partial<UiPrefs>) => useApp.getState().setUi(p);

function Row({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-4 py-2 border-b border-line last:border-0">
      <div className="flex-1 min-w-0">
        <p className="text-sm text-fg">{label}</p>
        {hint && <p className="text-2xs text-fg-3">{hint}</p>}
      </div>
      {children}
    </div>
  );
}
const Toggle = ({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) => (
  <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} className={cx("w-10 h-6 rounded-sm p-0.5 transition-colors focus-visible:outline-2 focus-visible:outline-signal", on ? "bg-signal" : "bg-surface-2 border border-line")}>
    <span className={cx("block size-5 rounded-xs bg-fg transition-transform", on && "translate-x-4 bg-on-signal")} />
  </button>
);
const sel = "h-8 px-2 rounded-md bg-bg border border-line text-sm";
const inp = "h-8 px-2 rounded-md bg-bg border border-line text-sm outline-none focus:border-signal";

function SettingsDialog({ tab }: { tab: Tab }) {
  const { t } = useTranslation();
  const close = () => useSettings.setState({ tab: null });
  const tabs: Tab[] = ["general", "shortcuts", "accounts", "digest", "backup", "about"];
  return (
    <Dialog open title={t("settings.title")} onClose={close} width={720}>
      <Tabs value={tab} onChange={(v) => useSettings.setState({ tab: v })} tabs={tabs.map((id) => ({ id, label: t(`settings.tab.${id}`) }))}>
        <div className="min-h-[380px] max-h-[62vh] overflow-y-auto pt-3 pr-1">
          {tab === "general" && <General />}
          {tab === "shortcuts" && <Shortcuts />}
          {tab === "accounts" && <Accounts />}
          {tab === "digest" && <DigestTab />}
          {tab === "backup" && <Backup />}
          {tab === "about" && <About />}
        </div>
      </Tabs>
    </Dialog>
  );
}

/** Avisa quando a tecla de zoom escolhida conflita com gestos (pinça do trackpad, rolar dentro dos nós). */
export function zoomConflict(mod: UiPrefs["zoomModifier"], t: (k: string) => string): string | undefined {
  if (mod === "alt") return t("settings.zoomConflict.alt");
  if (mod === "none") return t("settings.zoomConflict.none");
  return undefined;
}

/** Bolinhas dos presets de accent + um seletor de cor próprio. */
function AccentPicker() {
  const { t } = useTranslation();
  const pref = useApp((s) => s.ui.accent) ?? DEFAULT_ACCENT;
  const theme = useResolvedTheme();
  const custom = isCustomAccent(pref);
  const swatch = "size-6 rounded-sm border outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-surface focus-visible:ring-fg";
  return (
    <div role="radiogroup" aria-label={t("settings.accent")} className="flex items-center gap-2">
      {ACCENT_PRESETS.map((p) => {
        const on = pref === p.id;
        return (
          <button
            key={p.id}
            type="button"
            role="radio"
            aria-checked={on}
            title={t(`settings.accents.${p.id}`)}
            aria-label={t(`settings.accents.${p.id}`)}
            onClick={() => setUi({ accent: p.id })}
            className={cx(swatch, on ? "border-fg ring-1 ring-fg ring-offset-2 ring-offset-surface" : "border-line")}
            style={{ background: p[theme] }}
          />
        );
      })}
      <label
        title={t("settings.accents.custom")}
        className={cx(swatch, "relative overflow-hidden cursor-pointer", custom ? "border-fg ring-1 ring-fg ring-offset-2 ring-offset-surface" : "border-line border-dashed")}
        style={custom ? { background: pref } : undefined}
      >
        {!custom && <span className="absolute inset-0 grid place-items-center text-xs text-fg-3">+</span>}
        <input
          type="color"
          role="radio"
          aria-checked={custom}
          aria-label={t("settings.accents.custom")}
          value={accentColor(pref, theme).toLowerCase()}
          onChange={(e) => setUi({ accent: e.target.value.toUpperCase() })}
          className="absolute inset-0 opacity-0 cursor-pointer"
        />
      </label>
    </div>
  );
}

function General() {
  const { t } = useTranslation();
  const ui = useApp((s) => s.ui);
  return (
    <div>
      <Row label={t("settings.theme")}>
        <select className={sel} value={ui.theme} onChange={(e) => setUi({ theme: e.target.value as ThemePref })} aria-label={t("settings.theme")}>
          {(["dark", "light", "system"] as const).map((v) => (
            <option key={v} value={v}>
              {t(`settings.themes.${v}`)}
            </option>
          ))}
        </select>
      </Row>
      <Row label={t("settings.accent")} hint={t("settings.accentHint")}>
        <AccentPicker />
      </Row>
      <Row label={t("settings.language")}>
        <select className={sel} value={ui.locale} onChange={(e) => (setUi({ locale: e.target.value as Locale }), void setLocale(e.target.value as Locale))} aria-label={t("settings.language")}>
          <option value="pt-BR">Português (Brasil)</option>
          <option value="en">English</option>
        </select>
      </Row>
      <Row label={t("settings.notifications")} hint={t("settings.notificationsHint")}>
        <Toggle label={t("settings.notifications")} on={ui.notifications} onChange={(v) => setUi({ notifications: v })} />
      </Row>
      <Row label={t("settings.keepAwake")} hint={t("settings.keepAwakeHint")}>
        <Toggle label={t("settings.keepAwake")} on={ui.keepAwake} onChange={(v) => setUi({ keepAwake: v })} />
      </Row>
      <Row label={t("settings.installSkills")} hint={t("settings.installSkillsHint")}>
        <Toggle label={t("settings.installSkills")} on={ui.installSkills !== false} onChange={(v) => setUi({ installSkills: v })} />
      </Row>
      <Row label={t("settings.cables")}>
        <select className={sel} value={ui.cableStyle ?? "rope"} onChange={(e) => setUi({ cableStyle: e.target.value as "rope" })} aria-label={t("settings.cables")}>
          <option value="rope">{t("settings.rope")}</option>
          <option value="circuit">{t("settings.circuit")}</option>
        </select>
      </Row>
      <Row label={t("settings.material")} hint={ui.nodeMaterial === "glass" ? t("settings.materialHint") : undefined}>
        <select className={sel} value={ui.nodeMaterial ?? "opaque"} onChange={(e) => setUi({ nodeMaterial: e.target.value as "opaque" | "glass" })} aria-label={t("settings.material")}>
          <option value="opaque">{t("settings.opaque")}</option>
          <option value="glass">{t("settings.glass")}</option>
        </select>
      </Row>
      <Row label={t("settings.selection")}>
        <select className={sel} value={ui.selectionStyle ?? "dashed"} onChange={(e) => setUi({ selectionStyle: e.target.value as "dashed" | "solid" | "glow" })} aria-label={t("settings.selection")}>
          {(["dashed", "solid", "glow"] as const).map((v) => (
            <option key={v} value={v}>
              {t(`settings.sel.${v}`)}
            </option>
          ))}
        </select>
      </Row>
      <Row label={t("settings.zoomMod")} hint={zoomConflict(ui.zoomModifier, t)}>
        <select className={sel} value={ui.zoomModifier ?? "any"} onChange={(e) => setUi({ zoomModifier: e.target.value as NonNullable<UiPrefs["zoomModifier"]> })} aria-label={t("settings.zoomMod")}>
          {(["any", "ctrl", "alt", "none"] as const).map((v) => (
            <option key={v} value={v}>
              {t(`settings.zoom.${v}`)}
            </option>
          ))}
        </select>
      </Row>
      <Row label={t("settings.minimap")}>
        <Toggle label={t("settings.minimap")} on={ui.minimapVisible} onChange={(v) => setUi({ minimapVisible: v })} />
      </Row>
      <Row label={t("settings.editor")} hint={t("settings.editorHint")}>
        <input className={inp} value={ui.editor ?? ""} placeholder="code" onChange={(e) => setUi({ editor: e.target.value })} aria-label={t("settings.editor")} />
      </Row>
      <Row label={t("settings.confirmClose")}>
        <Toggle label={t("settings.confirmClose")} on={ui.confirmClose !== false} onChange={(v) => setUi({ confirmClose: v })} />
      </Row>
      <Row label={t("settings.autoBackup")}>
        <Toggle label={t("settings.autoBackup")} on={ui.autoBackup !== false} onChange={(v) => setUi({ autoBackup: v })} />
      </Row>
      <Row label={t("settings.checkUpdates")} hint={t("settings.checkUpdatesHint")}>
        <Toggle label={t("settings.checkUpdates")} on={ui.checkUpdates !== false} onChange={(v) => setUi({ checkUpdates: v })} />
      </Row>
      <Row label={t("settings.computerUse")} hint={t("settings.computerUseHint")}>
        <Toggle label={t("settings.computerUse")} on={!!ui.computerUse} onChange={(v) => setUi({ computerUse: v })} />
      </Row>
    </div>
  );
}

function Shortcuts() {
  const { t } = useTranslation();
  const custom = useApp((s) => s.ui.shortcuts) ?? {};
  const [rec, setRec] = useState<ShortcutId | null>(null);
  const [q, setQ] = useState("");

  useEffect(() => {
    if (!rec) return;
    const onKey = (e: KeyboardEvent) => {
      if (["Control", "Shift", "Alt", "Meta"].includes(e.key)) return;
      e.preventDefault();
      e.stopPropagation();
      if (e.key === "Escape") return setRec(null);
      const combo = eventToCombo(e);
      const clash = SHORTCUTS.find((s) => s.id !== rec && keysFor(s.id).includes(combo));
      if (clash) toast(t("settings.clash", { name: t(`shortcuts.desc.${clash.id}`) }));
      setUi({ shortcuts: { ...custom, [rec]: [combo] } });
      setRec(null);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [rec, custom, t]);

  const list = SHORTCUTS.filter((s) => !q || t(`shortcuts.desc.${s.id}`).toLowerCase().includes(q.toLowerCase()));
  return (
    <div>
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("settings.searchShortcut")} aria-label={t("settings.searchShortcut")} className={cx(inp, "w-full mb-2")} />
      {list.map((s) => (
        <Row key={s.id} label={t(`shortcuts.desc.${s.id}`)}>
          <button type="button" onClick={() => setRec(s.id)} className={cx("min-w-28 h-7 px-2 rounded-md border text-xs", rec === s.id ? "border-signal text-signal" : "border-line")} aria-label={t("settings.remap", { name: t(`shortcuts.desc.${s.id}`) })}>
            {rec === s.id ? t("settings.pressKeys") : keysFor(s.id).map((k) => <Kbd key={k}>{formatCombo(k)}</Kbd>)}
          </button>
          {custom[s.id] ? (
            <button type="button" aria-label={t("settings.resetShortcut")} title={t("settings.resetShortcut")} onClick={() => setUi({ shortcuts: Object.fromEntries(Object.entries(custom).filter(([k]) => k !== s.id)) })} className="size-7 grid place-items-center rounded-md hover:bg-surface-2">
              <RotateCcw size={13} />
            </button>
          ) : (
            <span className="size-7" />
          )}
        </Row>
      ))}
    </div>
  );
}

function Ring({ value, max, label }: { value: number; max?: number; label: string }) {
  const pct = max ? Math.min(1, value / max) : 0;
  const c = 2 * Math.PI * 14;
  return (
    <div className="flex flex-col items-center gap-0.5" title={label}>
      <svg width="36" height="36" viewBox="0 0 36 36" role="img" aria-label={`${label}: ${value}${max ? `/${max}` : ""}`}>
        <circle cx="18" cy="18" r="14" fill="none" stroke="var(--orch-line)" strokeWidth="4" />
        {max ? <circle cx="18" cy="18" r="14" fill="none" stroke={pct > 0.85 ? "var(--orch-danger)" : "var(--orch-signal)"} strokeWidth="4" strokeDasharray={`${pct * c} ${c}`} transform="rotate(-90 18 18)" /> : null}
        <text x="18" y="22" textAnchor="middle" fontSize="10" fill="var(--orch-fg)">
          {value}
        </text>
      </svg>
      <span className="text-[10px] text-fg-3">{label}</span>
    </div>
  );
}

function Accounts() {
  const { t } = useTranslation();
  const accounts = useApp((s) => s.accounts) ?? [];
  const [agent, setAgent] = useState("claude");
  const [name, setName] = useState("");
  const fmt = (ms: number | null) => (ms ? new Date(ms).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "—");
  return (
    <div className="flex flex-col gap-3">
      <p className="text-xs text-fg-3">{t("settings.accountsHint")}</p>
      {accounts.map((a) => {
        const u = usageCounts(a.usage);
        return (
          <div key={a.id} className="flex items-center gap-3 p-2 rounded-md border border-line">
            <div className="flex-1 min-w-0">
              <p className="text-sm">
                {a.name} <span className="text-2xs text-fg-3">· {a.agent}</span>
              </p>
              <p className="text-2xs text-fg-3 truncate" title={a.dir}>
                {ACCOUNT_ENV[a.agent]}=…{a.dir.slice(-24)} · {t("settings.reset5h", { time: fmt(u.reset5h) })}
              </p>
              <div className="flex gap-2 mt-1 text-2xs text-fg-3">
                <label className="flex items-center gap-1">
                  {t("settings.limit5h")}
                  <input type="number" min={0} className={cx(inp, "w-16 h-6")} value={a.limit5h ?? ""} onChange={(e) => updateAccount(a.id, { limit5h: Number(e.target.value) || undefined })} />
                </label>
                <label className="flex items-center gap-1">
                  {t("settings.limitWeek")}
                  <input type="number" min={0} className={cx(inp, "w-16 h-6")} value={a.limitWeek ?? ""} onChange={(e) => updateAccount(a.id, { limitWeek: Number(e.target.value) || undefined })} />
                </label>
              </div>
            </div>
            <Ring value={u.h5} max={a.limit5h} label="5h" />
            <Ring value={u.week} max={a.limitWeek} label={t("settings.week")} />
            <button type="button" aria-label={t("common.delete")} onClick={() => void confirmDialog(t("settings.confirmAccount", { name: a.name }), { danger: true }).then((ok) => ok && removeAccount(a.id))} className="size-7 grid place-items-center rounded-md hover:bg-surface-2 hover:text-danger">
              <Trash2 size={14} />
            </button>
          </div>
        );
      })}
      <form
        className="flex gap-2 items-center"
        onSubmit={(e) => {
          e.preventDefault();
          if (name.trim()) void createAccount(agent, name.trim()).then(() => setName(""));
        }}
      >
        <select className={sel} value={agent} onChange={(e) => setAgent(e.target.value)} aria-label={t("settings.agent")}>
          {Object.keys(ACCOUNT_ENV).map((a) => (
            <option key={a} value={a}>
              {a}
            </option>
          ))}
        </select>
        <input className={cx(inp, "flex-1")} value={name} onChange={(e) => setName(e.target.value)} placeholder={t("settings.accountName")} aria-label={t("settings.accountName")} />
        <Button type="submit" disabled={!name.trim()}>
          {t("settings.addAccount")}
        </Button>
      </form>
    </div>
  );
}

function DigestTab() {
  const { t } = useTranslation();
  const d = { ...DIGEST_DEFAULT, ...useApp((s) => s.ui.digest) };
  const set = (p: Partial<typeof d>) => setUi({ digest: { ...d, ...p } });
  return (
    <div>
      <p className="text-xs text-fg-3 mb-2">{t("settings.digestHint")}</p>
      <Row label={t("settings.digestOn")}>
        <Toggle label={t("settings.digestOn")} on={d.enabled} onChange={(v) => set({ enabled: v })} />
      </Row>
      <Row label={t("settings.digestUrl")}>
        <input className={cx(inp, "w-64")} value={d.url} onChange={(e) => set({ url: e.target.value })} aria-label={t("settings.digestUrl")} />
      </Row>
      <Row label={t("settings.digestModel")}>
        <input className={cx(inp, "w-64")} value={d.model} onChange={(e) => set({ model: e.target.value })} aria-label={t("settings.digestModel")} />
      </Row>
      <Row label={t("settings.digestNotify")}>
        <Toggle label={t("settings.digestNotify")} on={!!d.notifyOnFinish} onChange={(v) => set({ notifyOnFinish: v })} />
      </Row>
      <Button className="mt-3" onClick={() => void llm("Reply with the single word: OK").then((r) => toast(`✓ ${r.slice(0, 40)}`), (e) => toast(`${t("digest.error")} ${String(e.message ?? e)}`))}>
        {t("settings.digestTest")}
      </Button>
    </div>
  );
}

const BACKUP_KEEP = 10;

export async function createBackup(): Promise<string> {
  const root = await storageRoot();
  const dir = join(join(root, "backups"), new Date().toISOString().replace(/[:.]/g, "-"));
  await fileOp("copy", root, dir);
  // Mantém só os últimos BACKUP_KEEP.
  const all = (await listDir(join(root, "backups"))).filter((e) => e.dir).sort((a, b) => a.name.localeCompare(b.name));
  for (const old of all.slice(0, Math.max(0, all.length - BACKUP_KEEP))) await fileOp("remove", old.path).catch(() => {});
  return dir;
}

/** Backup automático: um por hora enquanto o app está aberto (desligável em Geral). */
export function startAutoBackup() {
  if (!isTauri) return;
  const id = window.setInterval(() => {
    if (useApp.getState().ui.autoBackup !== false) void createBackup().catch(() => {});
  }, 3600_000);
  return () => window.clearInterval(id);
}

function Backup() {
  const { t } = useTranslation();
  const [list, setList] = useState<Entry[]>([]);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    void storageRoot()
      .then((r) => listDir(join(r, "backups")))
      .then((l) => setList(l.filter((e) => e.dir).sort((a, b) => b.name.localeCompare(a.name))))
      .catch(() => setList([]));
  }, [tick]);
  const restore = async (e: Entry) => {
    if (!(await confirmDialog(t("settings.confirmRestore", { name: e.name }), { danger: true }))) return;
    const root = await storageRoot();
    await createBackup();
    await fileOp("copy", join(e.path, "state.json"), join(root, "state.json")).catch(() => {});
    await fileOp("copy", join(e.path, "workspaces"), join(root, "workspaces")).catch(() => {});
    toast(t("settings.restored"));
    window.setTimeout(() => window.location.reload(), 800);
  };
  return (
    <div className="flex flex-col gap-2">
      <p className="text-xs text-fg-3">{t("settings.backupHint", { n: BACKUP_KEEP })}</p>
      <Button variant="signal" disabled={!isTauri} onClick={() => void createBackup().then(() => (toast(t("settings.backupDone")), setTick((n) => n + 1)), (e) => toast(String(e)))}>
        {t("settings.backupNow")}
      </Button>
      {list.map((e) => (
        <div key={e.path} className="flex items-center gap-2 p-2 rounded-md border border-line text-sm">
          <span className="flex-1 font-mono text-xs">{e.name}</span>
          <Button size="sm" onClick={() => void restore(e)}>
            {t("settings.restore")}
          </Button>
        </div>
      ))}
    </div>
  );
}

/** Diagnóstico local: versão, SO e contagens. Sem nomes, caminhos ou conteúdo. */
export function diagnostics(): string {
  const s = useApp.getState();
  return [
    `ORCH ${APP_VERSION}`,
    `OS: ${navigator.userAgent}`,
    `locale: ${s.ui.locale} · theme: ${s.ui.theme}`,
    `hubs: ${s.hubs.length} · workspaces: ${s.workspaces.length} · rooms: ${s.workspaces.filter((w) => w.room).length}`,
    `roles: ${s.roles.length} · routines: ${(s.routines ?? []).length} · accounts: ${(s.accounts ?? []).length}`,
    `digest: ${s.ui.digest?.enabled ? "on" : "off"}`,
  ].join("\n");
}

function UpdateRow() {
  const { t } = useTranslation();
  const { status, version, progress } = useUpdates();
  if (!isTauri) return null;
  const label =
    status === "checking" ? t("updates.checking")
    : status === "none" ? t("updates.upToDate")
    : status === "available" ? t("updates.available", { version })
    : status === "downloading" ? t("updates.downloading", { progress: progress ?? 0 })
    : status === "error" ? t("updates.failed")
    : "";
  return (
    <div className="flex items-center gap-3">
      {status === "available" ? (
        <Button onClick={() => void installUpdate()}>{t("updates.install")}</Button>
      ) : (
        <Button variant="ghost" disabled={status === "checking" || status === "downloading"} onClick={() => void checkForUpdate()}>
          {t("updates.check")}
        </Button>
      )}
      <span className="text-xs text-fg-3" aria-live="polite">{label}</span>
    </div>
  );
}

function About() {
  const { t } = useTranslation();
  const report = async () => {
    await navigator.clipboard.writeText(`### ${t("settings.whatHappened")}\n\n\n### Diagnostics\n\`\`\`\n${diagnostics()}\n\`\`\``);
    toast(t("settings.reportCopied"));
    const url = `${REPO_URL}/issues/new`;
    await import("@tauri-apps/plugin-opener").then((m) => m.openUrl(url)).catch(() => window.open(url, "_blank", "noopener"));
  };
  return (
    <div className="flex flex-col gap-3 text-sm">
      <p>
        <strong>ORCH {APP_VERSION}</strong> — {t("settings.aboutText")}
      </p>
      <UpdateRow />
      <p className="text-xs text-fg-3">{t("settings.privacy")}</p>
      <pre className="p-2 rounded-md bg-bg text-2xs font-mono text-fg-2 whitespace-pre-wrap">{diagnostics()}</pre>
      <div className="flex gap-2">
        <Button onClick={() => void report()}>
          <Bug size={14} /> {t("settings.report")}
        </Button>
        <Button variant="ghost" onClick={() => void import("@tauri-apps/plugin-opener").then((m) => m.openUrl(REPO_URL)).catch(() => window.open(REPO_URL, "_blank", "noopener"))}>
          GitHub
        </Button>
      </div>
    </div>
  );
}

