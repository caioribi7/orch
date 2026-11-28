/**
 * Quick Start: aparece dentro de um nó de terminal novo. Escolhe agente (preset), diretório,
 * ambiente e papel; "Iniciar" grava a configuração no nó e o terminal abre.
 */
import { terminalDefaults } from "@/canvas/defaults";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Check, Play, Settings2 } from "lucide-react";
import type { CanvasNode, EnvKind, Id, TerminalConfig } from "@/core/model";
import { useApp } from "@/state/appStore";
import { useCanvas } from "@/state/canvasStore";
import { Button, cx } from "@/design/ui";
import { updateNodes } from "@/canvas/ops";
import { PRESETS, detectAgents, executableOf, presetById } from "./presets";
import { allRoles, roleAgent } from "./roles";
import { openRolesDialog } from "./RolesDialog";

const ENVS: EnvKind[] = ["local", "wsl", "ssh", "docker"];

export function QuickStart({ node, wsId }: { node: CanvasNode; wsId: Id }) {
  const { t } = useTranslation();
  const ws = useApp((s) => s.workspaces.find((w) => w.id === wsId));
  const customRoles = useApp((s) => s.roles);
  const [found, setFound] = useState<Record<string, string | null> | null>(null);
  const [preset, setPreset] = useState("shell");
  const [custom, setCustom] = useState("");
  const [cwd, setCwd] = useState("");
  const [env, setEnv] = useState<EnvKind>("local");
  const [target, setTarget] = useState("");
  const [roleId, setRoleId] = useState<string>("");
  const [lead, setLead] = useState(false);

  useEffect(() => {
    void detectAgents().then(setFound);
  }, []);

  const command = preset === "custom" ? custom : presetById(preset).command;
  const needsTarget = env === "ssh" || env === "docker";
  const canStart = (preset !== "custom" || custom.trim() !== "") && (!needsTarget || target.trim() !== "");

  const start = () => {
    if (!canStart) return;
    const p = presetById(preset);
    const role = allRoles(customRoles).find((r) => r.id === roleId);
    const cfg: TerminalConfig = {
      preset,
      command: command.trim(),
      cwd: cwd.trim(),
      env: { kind: env, target: target.trim() },
      roleId: roleId || undefined,
      ...(lead ? { lead: true } : {}),
      fontSize: 13,
      ...terminalDefaults(),
    };
    const c = useCanvas.getState().canvases[wsId];
    if (!c) return;
    const isDefaultTitle = /^Terminal( \d+)?$/.test(node.title);
    const title = isDefaultTitle ? (role ? `${role.name} · ${p.id === "custom" ? executableOf(command) : p.label}` : p.id === "custom" ? executableOf(command) : p.label) : node.title;
    useCanvas.getState().commit(
      wsId,
      updateNodes(c.doc, [node.id], (n) => ({ ...n, term: cfg, title, color: n.color ?? role?.color ?? p.color })),
    );
  };

  const stop = (e: React.PointerEvent | React.WheelEvent) => e.stopPropagation();

  return (
    <div
      className="flex-1 min-h-0 overflow-y-auto p-4 flex flex-col gap-4 text-sm"
      data-scrollable
      onPointerDown={stop}
      onKeyDown={(e) => {
        if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) start();
      }}
    >
      <div>
        <h3 className="text-2xs uppercase tracking-wider text-fg-3 mb-2">{t("terminal.qs.agent")}</h3>
        <div role="radiogroup" aria-label={t("terminal.qs.agent")} className="grid grid-cols-[repeat(auto-fill,minmax(130px,1fr))] gap-1.5">
          {PRESETS.map((p) => {
            const exe = executableOf(p.command);
            const installed = !exe || (found ? !!found[exe] : null);
            const Icon = p.icon;
            return (
              <button
                key={p.id}
                type="button"
                role="radio"
                aria-checked={preset === p.id}
                onClick={() => setPreset(p.id)}
                className={cx(
                  "flex items-center gap-2 h-10 px-2.5 rounded-md border text-left transition-colors",
                  preset === p.id ? "border-accent bg-accent-soft text-fg" : "border-line hover:border-fg-3 text-fg-2",
                )}
              >
                <Icon size={15} style={{ color: p.color }} aria-hidden />
                <span className="flex-1 truncate text-xs font-semibold">{p.label}</span>
                {exe && installed === true && <Check size={13} className="text-signal" aria-label={t("terminal.qs.installed")} />}
                {exe && installed === false && <span className="text-2xs text-fg-3">{t("terminal.qs.missing")}</span>}
              </button>
            );
          })}
        </div>
        {preset === "custom" && (
          <input
            value={custom}
            onChange={(e) => setCustom(e.target.value)}
            placeholder={t("terminal.qs.customPlaceholder")}
            aria-label={t("terminal.qs.command")}
            className="mt-2 w-full h-8 px-2.5 bg-bg border border-line rounded-md text-xs font-mono focus:border-signal focus:outline-none"
          />
        )}
        {preset !== "shell" && preset !== "custom" && found && !found[executableOf(command)] && env === "local" && (
          <p className="mt-2 text-xs text-attention">{t("terminal.qs.notFoundHint", { cmd: command })}</p>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3">
        <label className="flex flex-col gap-1.5">
          <span className="text-2xs uppercase tracking-wider text-fg-3">{t("terminal.qs.env")}</span>
          <select
            value={env}
            onChange={(e) => setEnv(e.target.value as EnvKind)}
            className="h-8 px-2 bg-bg border border-line rounded-md text-xs focus:border-signal focus:outline-none"
          >
            {ENVS.map((k) => (
              <option key={k} value={k}>
                {t(`terminal.env.${k}`)}
              </option>
            ))}
          </select>
        </label>
        {env !== "local" ? (
          <label className="flex flex-col gap-1.5">
            <span className="text-2xs uppercase tracking-wider text-fg-3">{t(`terminal.target.${env}`)}</span>
            <input
              value={target}
              onChange={(e) => setTarget(e.target.value)}
              placeholder={t(`terminal.targetPlaceholder.${env}`)}
              className="h-8 px-2.5 bg-bg border border-line rounded-md text-xs font-mono focus:border-signal focus:outline-none"
            />
          </label>
        ) : (
          <div />
        )}
        <label className="flex flex-col gap-1.5 col-span-2">
          <span className="text-2xs uppercase tracking-wider text-fg-3">{t("terminal.qs.cwd")}</span>
          <input
            value={cwd}
            onChange={(e) => setCwd(e.target.value)}
            placeholder={ws?.dir || t("terminal.qs.cwdPlaceholder")}
            className="h-8 px-2.5 bg-bg border border-line rounded-md text-xs font-mono focus:border-signal focus:outline-none"
          />
        </label>
      </div>

      <div>
        <div className="flex items-center justify-between mb-2">
          <h3 className="text-2xs uppercase tracking-wider text-fg-3">{t("terminal.qs.role")}</h3>
          <button type="button" onClick={() => openRolesDialog()} className="text-2xs text-fg-3 hover:text-fg inline-flex items-center gap-1">
            <Settings2 size={12} /> {t("roles.manage")}
          </button>
        </div>
        <div role="radiogroup" aria-label={t("terminal.qs.role")} className="flex flex-wrap gap-1.5">
          {[{ id: "", name: t("terminal.qs.noRole"), color: "var(--orch-fg-3)" }, ...allRoles(customRoles)].map((r) => (
            <button
              key={r.id || "none"}
              type="button"
              role="radio"
              aria-checked={roleId === r.id}
              onClick={() => {
                setRoleId(r.id);
                const a = roleAgent(r.id);
                if (a) setPreset(a);
                if (r.id === "lead") setLead(true);
              }}
              className={cx(
                "h-7 px-2.5 rounded-full border text-xs inline-flex items-center gap-1.5",
                roleId === r.id ? "border-current font-semibold" : "border-line text-fg-2 hover:border-fg-3",
              )}
              style={roleId === r.id ? { color: r.color } : undefined}
            >
              <span className="size-2 rounded-full" style={{ background: r.color }} />
              {r.name}
            </button>
          ))}
        </div>
      </div>

      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" className="accent-[var(--orch-accent)]" checked={lead} onChange={(e) => setLead(e.target.checked)} />
        <span>{t("lead.checkbox")}</span>
        <span className="text-xs text-fg-3">· {t("lead.hintShort")}</span>
      </label>

      <div className="mt-auto flex justify-end">
        <Button variant="primary" onClick={start} disabled={!canStart}>
          <Play size={14} /> {t("terminal.qs.start")}
        </Button>
      </div>
    </div>
  );
}
