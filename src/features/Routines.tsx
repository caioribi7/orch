/**
 * Rotinas (Ctrl+Alt+O): um prompt mandado a um terminal a cada N minutos.
 * "a && b" = passos: o próximo só vai quando o agente terminar de responder o anterior.
 * Pausar/retomar, rodar agora e histórico (últimas 20 execuções). O agendador olha a cada 20 s.
 */
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { create } from "zustand";
import { Clock, Pause, Pencil, Play, Trash2, Zap } from "lucide-react";
import type { Id, Routine } from "@/core/model";
import { Button, Dialog, Field, Input, Textarea, cx, confirmDialog } from "@/design/ui";
import { useApp } from "@/state/appStore";
import { useCanvas } from "@/state/canvasStore";
import { askTerminal } from "./agentIO";
import { isDue, splitChain } from "./pure";

export const useRoutineRun = create<{ running: Record<Id, boolean> }>()(() => ({ running: {} }));

function patchRoutine(id: Id, fn: (r: Routine) => Routine) {
  useApp.setState((s) => ({ routines: (s.routines ?? []).map((r) => (r.id === id ? fn(r) : r)) }));
}

export function addRoutine(r: Omit<Routine, "id" | "lastRun" | "history">): Id {
  const id = crypto.randomUUID();
  useApp.setState((s) => ({ routines: [...(s.routines ?? []), { ...r, id, lastRun: Date.now(), history: [] }] }));
  return id;
}
export const removeRoutine = (id: Id) => useApp.setState((s) => ({ routines: (s.routines ?? []).filter((r) => r.id !== id) }));
export const setPaused = (id: Id, paused: boolean) => patchRoutine(id, (r) => ({ ...r, paused }));

export async function runRoutine(id: Id) {
  const r = useApp.getState().routines?.find((x) => x.id === id);
  if (!r || useRoutineRun.getState().running[id]) return;
  useRoutineRun.setState((s) => ({ running: { ...s.running, [id]: true } }));
  patchRoutine(id, (x) => ({ ...x, lastRun: Date.now() }));
  let ok = true;
  let note: string | undefined;
  try {
    for (const step of splitChain(r.prompt)) await askTerminal(r.node, step);
  } catch (e) {
    ok = false;
    note = String((e as Error).message ?? e);
  }
  patchRoutine(id, (x) => ({ ...x, history: [...(x.history ?? []), { at: Date.now(), ok, ...(note ? { note } : {}) }].slice(-20) }));
  useRoutineRun.setState((s) => ({ running: { ...s.running, [id]: false } }));
}

export function startRoutines() {
  const tick = () => {
    const now = Date.now();
    for (const r of useApp.getState().routines ?? []) if (isDue(r, now)) void runRoutine(r.id);
  };
  const h = window.setInterval(tick, 20_000);
  return () => window.clearInterval(h);
}

/** Selo no cabeçalho do terminal que tem rotina (pulsa enquanto roda). */
export function RoutineBadge({ node }: { node: Id }) {
  const { t } = useTranslation();
  const list = useApp((s) => s.routines)?.filter((r) => r.node === node) ?? [];
  const running = useRoutineRun((s) => list.some((r) => s.running[r.id]));
  if (!list.length) return null;
  const active = list.some((r) => !r.paused);
  return (
    <span title={t("routines.badge", { n: list.length })} className={cx("shrink-0", running ? "text-signal animate-pulse" : active ? "text-fg-2" : "text-fg-3 opacity-50")}>
      <Clock size={12} aria-label={t("routines.badge", { n: list.length })} />
    </span>
  );
}

export const useRoutinesDialog = create<{ open: boolean }>()(() => ({ open: false }));
export const openRoutines = () => useRoutinesDialog.setState((s) => ({ open: !s.open }));

export function RoutinesHost() {
  return useRoutinesDialog((s) => s.open) ? <RoutinesDialog /> : null;
}

function RoutinesDialog() {
  const { t } = useTranslation();
  const wsId = useApp((s) => s.activeWorkspaceId)!;
  const routines = (useApp((s) => s.routines) ?? []).filter((r) => r.wsId === wsId);
  const running = useRoutineRun((s) => s.running);
  const terms = Object.values(useCanvas((s) => s.canvases[wsId]?.doc.nodes) ?? {}).filter((n) => n.kind === "terminal");
  const [form, setForm] = useState({ node: terms[0]?.id ?? "", name: "", prompt: "", every: "60" });
  const close = () => useRoutinesDialog.setState({ open: false });
  const title = (id: Id) => terms.find((n) => n.id === id)?.title ?? "?";

  const [editing, setEditing] = useState<Id | null>(null);
  const add = () => {
    const every = Number(form.every);
    if (!form.node || !form.prompt.trim() || !(every > 0)) return;
    const data = { node: form.node, name: form.name.trim() || form.prompt.trim().slice(0, 30), prompt: form.prompt.trim(), everyMin: every };
    if (editing) patchRoutine(editing, (r) => ({ ...r, ...data }));
    else addRoutine({ wsId, ...data });
    setEditing(null);
    setForm({ ...form, name: "", prompt: "" });
  };
  const edit = (r: Routine) => {
    setEditing(r.id);
    setForm({ node: r.node, name: r.name, prompt: r.prompt, every: String(r.everyMin) });
  };

  return (
    <Dialog open title={t("routines.title")} onClose={close} width={600}>
      <div className="flex flex-col gap-1 max-h-[40vh] overflow-y-auto mb-4">
        {!routines.length && <p className="text-sm text-fg-3">{t("routines.empty")}</p>}
        {routines.map((r) => {
          const last = r.history?.[r.history.length - 1];
          return (
            <div key={r.id} className="flex items-center gap-2 p-2 rounded-md border border-line">
              <span className={cx("size-2 rounded-full shrink-0", running[r.id] ? "bg-signal animate-pulse" : r.paused ? "bg-fg-3" : "bg-signal/50")} aria-hidden />
              <div className="flex-1 min-w-0">
                <p className="text-sm truncate">{r.name}</p>
                <p className="text-2xs text-fg-3 truncate">
                  {title(r.node)} · {t("routines.every", { n: r.everyMin })}
                  {last && ` · ${new Date(last.at).toLocaleTimeString()} ${last.ok ? "✓" : `✗ ${last.note ?? ""}`}`}
                </p>
              </div>
              <button type="button" aria-label={t("routines.edit")} title={t("routines.edit")} onClick={() => edit(r)} className={cx("size-7 grid place-items-center rounded-md hover:bg-surface-2", editing === r.id && "text-signal")}>
                <Pencil size={14} />
              </button>
              <button type="button" aria-label={t("routines.runNow")} title={t("routines.runNow")} disabled={running[r.id]} onClick={() => void runRoutine(r.id)} className="size-7 grid place-items-center rounded-md hover:bg-surface-2 disabled:opacity-40">
                <Zap size={14} />
              </button>
              <button type="button" aria-label={t(r.paused ? "routines.resume" : "routines.pause")} title={t(r.paused ? "routines.resume" : "routines.pause")} onClick={() => setPaused(r.id, !r.paused)} className="size-7 grid place-items-center rounded-md hover:bg-surface-2">
                {r.paused ? <Play size={14} /> : <Pause size={14} />}
              </button>
              <button
                type="button"
                aria-label={t("common.delete")}
                title={t("common.delete")}
                onClick={() => void confirmDialog(t("routines.confirmDelete", { name: r.name }), { danger: true }).then((ok) => ok && removeRoutine(r.id))}
                className="size-7 grid place-items-center rounded-md hover:bg-surface-2 hover:text-danger"
              >
                <Trash2 size={14} />
              </button>
            </div>
          );
        })}
      </div>
      <h3 className="text-2xs uppercase tracking-wider text-fg-3 mb-2">{t(editing ? "routines.editing" : "routines.new")}</h3>
      {!terms.length ? (
        <p className="text-sm text-fg-3">{t("routines.noTerminals")}</p>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          <Field label={t("routines.terminal")}>
            {(a) => (<select id={a.id} value={form.node} onChange={(e) => setForm({ ...form, node: e.target.value })} className="h-9 px-2 rounded-md bg-bg border border-line text-sm">
              {terms.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.title}
                </option>
              ))}
            </select>)}
          </Field>
          <Field label={t("routines.everyLabel")}>
            {(a) => <Input id={a.id} type="number" min={1} value={form.every} onChange={(e) => setForm({ ...form, every: e.target.value })} />}
          </Field>
          <div className="col-span-2">
            <Field label={t("routines.name")}>
              {(a) => <Input id={a.id} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />}
            </Field>
          </div>
          <div className="col-span-2">
            <Field label={t("routines.prompt")} hint={t("routines.chainHint")}>
              {(a) => <Textarea id={a.id} aria-describedby={a.describedBy} rows={3} value={form.prompt} onChange={(e) => setForm({ ...form, prompt: e.target.value })} />}
            </Field>
          </div>
          <div className="col-span-2 flex justify-end">
            <Button variant="signal" onClick={add} disabled={!form.prompt.trim()}>
              {t("routines.add")}
            </Button>
          </div>
        </div>
      )}
    </Dialog>
  );
}
