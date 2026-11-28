/**
 * Command Bar (Ctrl+P / Ctrl+K): busca fuzzy (sem acento e sem caixa) em nós de todos os
 * workspaces, workspaces e ações. ">" = só ações. Ctrl+Alt+E abre só os elementos do workspace.
 * Num terminal: Tab = "Perguntar…" (digita no terminal), Alt+Enter = "Espiar" (tela atual, só leitura).
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { create } from "zustand";
import { Layers, Search, Zap } from "lucide-react";
import type { Id } from "@/core/model";
import { type ShortcutId, actionIds, keysFor, runAction } from "@/core/shortcuts";
import { cx, openMenu, type MenuItem } from "@/design/ui";
import { toast } from "@/design/ui/Toast";
import i18n from "@/core/i18n";
import { run } from "@/code/git";
import { openTerminalSettings } from "@/terminals/TerminalSettings";
import { useApp } from "@/state/appStore";
import { useCanvas } from "@/state/canvasStore";
import { loadCanvas } from "@/state/persist";
import { KIND_META } from "@/canvas/kinds";
import { goToEnd } from "@/canvas/cables/links";
import { restart, typeIntoTerminal, visibleLines } from "@/terminals/sessions";

const openUrl = (url: string) => import("@tauri-apps/plugin-opener").then((m) => m.openUrl(url)).catch(() => window.open(url, "_blank", "noopener"));
import { fuzzyFilter } from "./pure";

export const useCommandBar = create<{ open: boolean; elements: boolean }>()(() => ({ open: false, elements: false }));
export const openCommandBar = (elements = false) => useCommandBar.setState((s) => ({ open: !s.open || s.elements !== elements, elements }));

type Item =
  | { type: "node"; key: string; label: string; ws: Id; node: Id; kind: string }
  | { type: "ws"; key: string; label: string; ws: Id }
  | { type: "action"; key: string; label: string; id: ShortcutId; keys: string }
  | { type: "cmd"; key: string; label: string; run: () => void };

/** Abre a pasta do workspace no editor externo (Configurações → Geral → Editor externo). */
export async function openWorkspaceInEditor(wsId: Id) {
  const app = useApp.getState();
  const w = app.workspaces.find((x) => x.id === wsId);
  if (!w?.dir) return toast(i18n.t("commandBar.noDir"));
  const ide = w.ide || app.ui.editor || "code";
  const r = await run(ide, [w.dir]).catch((e) => ({ code: 1, stdout: "", stderr: String(e) }));
  if (r.code !== 0) toast(`${ide}: ${(r.stderr || "not found").trim()}`);
}

/** Ações do tipo de nó (Shift+Enter ou botão direito num item da lista). */
function nodeActions(it: Extract<Item, { type: "node" }>, x: number, y: number, close: () => void) {
  const t = i18n.t.bind(i18n);
  const go = () => goToEnd({ ws: it.ws, node: it.node });
  const items: MenuItem[] = [{ label: t("commandBar.ctx.go"), onSelect: go }];
  const node = useCanvas.getState().canvases[it.ws]?.doc.nodes[it.node];
  if (it.kind === "terminal")
    items.push(
      { label: t("commandBar.ctx.restart"), onSelect: () => void restart(it.node) },
      { label: t("commandBar.ctx.settings"), onSelect: () => openTerminalSettings(it.ws, it.node) },
      { label: t("commandBar.ctx.copyOutput"), onSelect: () => void navigator.clipboard.writeText((visibleLines(it.node)?.lines ?? []).join("\n")) },
    );
  if (it.kind === "portal" && node?.portal?.url) items.push({ label: t("commandBar.ctx.external"), onSelect: () => void openUrl(node.portal!.url) });
  if ((it.kind === "file" || it.kind === "fileTree") && node?.file?.path)
    items.push({ label: t("commandBar.ctx.copyPath"), onSelect: () => void navigator.clipboard.writeText(node.file!.path) });
  items.push({ label: t("commandBar.ctx.copyTitle"), onSelect: () => void navigator.clipboard.writeText(it.label) });
  close();
  openMenu({ x, y, items });
}

export function CommandBarHost() {
  return useCommandBar((s) => s.open) ? <CommandBar /> : null;
}

function CommandBar() {
  const { t } = useTranslation();
  const elements = useCommandBar((s) => s.elements);
  const workspaces = useApp((s) => s.workspaces);
  const activeWs = useApp((s) => s.activeWorkspaceId);
  const canvases = useCanvas((s) => s.canvases);
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(0);
  const [ask, setAsk] = useState<Extract<Item, { type: "node" }> | null>(null);
  const [peek, setPeek] = useState<string[] | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const close = () => useCommandBar.setState({ open: false });

  useEffect(() => {
    if (!elements) for (const w of workspaces) void loadCanvas(w.id);
  }, [elements, workspaces]);

  const items = useMemo<Item[]>(() => {
    const out: Item[] = [];
    for (const w of workspaces) {
      if (elements && w.id !== activeWs) continue;
      const doc = canvases[w.id]?.doc;
      for (const n of Object.values(doc?.nodes ?? {})) {
        if (n.kind === "group" || n.kind === "drawing") continue;
        out.push({ type: "node", key: `${w.id}/${n.id}`, label: elements ? n.title : `${n.title} @ ${w.name}`, ws: w.id, node: n.id, kind: n.kind });
      }
    }
    if (elements) return out;
    for (const w of workspaces) out.push({ type: "ws", key: w.id, label: w.name, ws: w.id });
    for (const id of actionIds()) out.push({ type: "action", key: id, label: t(`shortcuts.desc.${id}`), id, keys: keysFor(id)[0] ?? "" });
    if (activeWs) out.push({ type: "cmd", key: "openEditor", label: t("commandBar.openEditor"), run: () => void openWorkspaceInEditor(activeWs) });
    return out;
  }, [workspaces, canvases, elements, activeWs, t]);

  const actionsOnly = q.startsWith(">");
  const list = fuzzyFilter(actionsOnly ? q.slice(1) : q, actionsOnly ? items.filter((i) => i.type === "action") : items, (i) => i.label, 60);
  const cur = list[Math.min(sel, list.length - 1)];

  const pick = (it: Item | undefined) => {
    if (!it) return;
    close();
    if (it.type === "node") goToEnd({ ws: it.ws, node: it.node });
    else if (it.type === "ws") useApp.getState().setActiveWorkspace(it.ws);
    else if (it.type === "cmd") it.run();
    else window.setTimeout(() => runAction(it.id), 0);
  };

  const onKey = (e: React.KeyboardEvent) => {
    e.stopPropagation();
    if (e.key === "Escape") return ask || peek ? (setAsk(null), setPeek(null), setQ("")) : close();
    if (ask) {
      if (e.key === "Enter" && q.trim()) {
        typeIntoTerminal(ask.node, q.trim());
        close();
      }
      return;
    }
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      setSel((s) => Math.max(0, Math.min(list.length - 1, s + (e.key === "ArrowDown" ? 1 : -1))));
    } else if (e.key === "Tab" && cur?.type === "node" && cur.kind === "terminal") {
      e.preventDefault();
      setAsk(cur);
      setQ("");
    } else if (e.key === "Enter" && e.altKey && cur?.type === "node" && cur.kind === "terminal") {
      e.preventDefault();
      setPeek(visibleLines(cur.node)?.lines ?? [t("commandBar.notRunning")]);
    } else if (e.key === "Enter" && e.shiftKey && cur?.type === "node") {
      e.preventDefault();
      const r = (e.target as HTMLElement).getBoundingClientRect();
      nodeActions(cur, r.left + 40, r.bottom + 4, close);
    } else if (e.key === "Enter") pick(cur);
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-center pt-[12vh] bg-black/30" onMouseDown={close}>
      <div role="dialog" aria-modal="true" aria-label={t("commandBar.title")} className="w-[min(640px,92vw)] h-fit max-h-[70vh] flex flex-col rounded-lg border border-line bg-surface shadow-2xl overflow-hidden" onMouseDown={(e) => e.stopPropagation()}>
        <label className="flex items-center gap-2 h-11 px-3 border-b border-line text-fg-3">
          <Search size={15} aria-hidden />
          {ask && <span className="text-xs text-signal shrink-0">{t("commandBar.askTo", { name: ask.label })}</span>}
          <input
            ref={input}
            autoFocus
            value={q}
            onChange={(e) => (setQ(e.target.value), setSel(0))}
            onKeyDown={onKey}
            placeholder={ask ? t("commandBar.askPlaceholder") : t(elements ? "commandBar.elements" : "commandBar.placeholder")}
            aria-label={t("commandBar.title")}
            className="flex-1 bg-transparent text-sm text-fg outline-none"
          />
        </label>
        {peek ? (
          <pre className="flex-1 overflow-auto p-3 text-[11px] leading-4 font-mono text-fg-2 select-text">{peek.join("\n")}</pre>
        ) : (
          !ask && (
            <div role="listbox" className="flex-1 overflow-y-auto py-1">
              {!list.length && <p className="px-3 py-2 text-sm text-fg-3">{t("commandBar.none")}</p>}
              {list.map((it, i) => {
                const Icon = it.type === "node" ? KIND_META[it.kind as keyof typeof KIND_META].icon : it.type === "ws" ? Layers : Zap;
                return (
                  <button
                    key={it.key}
                    type="button"
                    role="option"
                    aria-selected={it === cur}
                    onMouseMove={() => setSel(i)}
                    onClick={() => pick(it)}
                    onContextMenu={(e) => {
                      if (it.type !== "node") return;
                      e.preventDefault();
                      nodeActions(it, e.clientX, e.clientY, close);
                    }}
                    className={cx("w-full h-8 px-3 flex items-center gap-2 text-sm text-left", it === cur && "bg-surface-2")}
                  >
                    <Icon size={14} className="text-fg-3 shrink-0" aria-hidden />
                    <span className="truncate">{it.label}</span>
                    <span className="ml-auto text-2xs text-fg-3 shrink-0">
                      {it.type === "action" ? it.keys : it.type === "cmd" ? "" : it.type === "ws" ? t("commandBar.workspace") : it.kind === "terminal" && it === cur ? t("commandBar.termHint") : t(`canvas.kinds.${it.kind}`)}
                    </span>
                  </button>
                );
              })}
            </div>
          )
        )}
      </div>
    </div>
  );
}
