/**
 * Prompt Composer (Ctrl+Shift+P): escrever o prompt com calma antes de mandar ao terminal.
 * - rascunho por terminal (fica guardado ao fechar);
 * - @ menciona nós ("Nome @ Workspace"), # escolhe arquivo, $ insere prompt salvo;
 * - colagem grande (> 800 caracteres ou > 2 linhas) vira pílula;
 * - Enter envia, Shift+Enter quebra linha; vazio, as teclas (setas, Enter, Tab, Ctrl+C) vão direto ao terminal.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { create } from "zustand";
import { Bookmark, Send, X } from "lucide-react";
import type { Id } from "@/core/model";
import { cx, promptDialog } from "@/design/ui";
import { toast } from "@/design/ui/Toast";
import i18n from "@/core/i18n";
import { useApp } from "@/state/appStore";
import { useCanvas } from "@/state/canvasStore";
import { typeIntoTerminal, focusTerminal } from "@/terminals/sessions";
import { basename, rel, searchFiles } from "@/code/git";
import { invoke } from "@tauri-apps/api/core";
import { isTauri } from "@/core/storage";
import { fileUrl } from "@/notes/noteStore";

const quotePath = (p: string) => (/\s/.test(p) ? `"${p}"` : p);
import { currentTerminal, sendKeys } from "./agentIO";
import { expandPills, fuzzyFilter, isBigPaste, pillToken } from "./pure";

export const useComposer = create<{ target: { id: Id; wsId: Id } | null }>()(() => ({ target: null }));
export function toggleComposer() {
  if (useComposer.getState().target) return useComposer.setState({ target: null });
  const t = currentTerminal();
  if (!t) return toast(i18n.t("composer.noTerminal"));
  useComposer.setState({ target: t });
}

const drafts = new Map<Id, { text: string; pastes: string[] }>();
const PASS: Record<string, string> = { Enter: "\r", ArrowUp: "\x1b[A", ArrowDown: "\x1b[B", ArrowRight: "\x1b[C", ArrowLeft: "\x1b[D", Tab: "\t", Backspace: "\x7f" };

type Sugg = { label: string; insert: string };

export function ComposerHost() {
  const target = useComposer((s) => s.target);
  return target ? <Composer key={target.id} target={target} /> : null;
}

function Composer({ target }: { target: { id: Id; wsId: Id } }) {
  const { t } = useTranslation();
  const d = drafts.get(target.id) ?? { text: "", pastes: [] };
  const [text, setText] = useState(d.text);
  const [pastes, setPastes] = useState(d.pastes);
  const [si, setSi] = useState(0);
  const [trigger, setTrigger] = useState<{ ch: string; q: string; start: number } | null>(null);
  const ta = useRef<HTMLTextAreaElement>(null);
  const title = useCanvas((s) => s.canvases[target.wsId]?.doc.nodes[target.id]?.title ?? "");
  const wsDir = useApp((s) => s.workspaces.find((w) => w.id === target.wsId)?.dir ?? "");
  const close = () => {
    useComposer.setState({ target: null });
    focusTerminal(target.id);
  };

  useEffect(() => {
    drafts.set(target.id, { text, pastes });
  }, [target.id, text, pastes]);

  // Sugestões do gatilho atual: @ e $ na hora; # busca arquivos (assíncrono).
  const [files, setFiles] = useState<Sugg[]>([]);
  const local = useMemo<Sugg[]>(() => {
    if (!trigger || trigger.ch === "#") return [];
    if (trigger.ch === "$") {
      const prompts = (useApp.getState().prompts ?? []).filter((p) => !p.wsId || p.wsId === target.wsId);
      return fuzzyFilter(trigger.q, prompts.map((p) => ({ label: p.name, insert: p.text })), (s) => s.label, 8);
    }
    const all: Sugg[] = [];
    for (const w of useApp.getState().workspaces) {
      const doc = useCanvas.getState().canvases[w.id]?.doc;
      for (const n of Object.values(doc?.nodes ?? {}))
        if (["terminal", "note", "binder", "squad"].includes(n.kind) && n.id !== target.id) {
          const label = w.id === target.wsId ? n.title : `${n.title} @ ${w.name}`;
          all.push({ label, insert: `@${label} ` });
        }
    }
    return fuzzyFilter(trigger.q, all, (s) => s.label, 8);
  }, [trigger, target.id, target.wsId]);
  useEffect(() => {
    if (trigger?.ch !== "#" || !wsDir || !trigger.q) return;
    let alive = true;
    const q = trigger.q;
    const h = window.setTimeout(
      () => void searchFiles(wsDir, q, false).then((r) => alive && setFiles(r.slice(0, 8).map(([p]) => ({ label: rel(wsDir, p), insert: `${rel(wsDir, p)} ` })))),
      150,
    );
    return () => {
      alive = false;
      window.clearTimeout(h);
    };
  }, [trigger, wsDir]);
  const sugg = trigger?.ch === "#" ? (trigger.q ? files : []) : local;

  const onChange = (v: string) => {
    setText(v);
    const caret = ta.current?.selectionStart ?? v.length;
    const m = /(^|\s)([@#$])([^\s@#$]*)$/.exec(v.slice(0, caret));
    setTrigger(m ? { ch: m[2]!, q: m[3]!, start: caret - m[3]!.length - 1 } : null);
    setSi(0);
  };

  const accept = (s: Sugg) => {
    if (!trigger) return;
    const caret = ta.current?.selectionStart ?? text.length;
    const next = text.slice(0, trigger.start) + s.insert + text.slice(caret);
    setText(next);
    setTrigger(null);
    window.setTimeout(() => {
      const p = trigger.start + s.insert.length;
      ta.current?.setSelectionRange(p, p);
      ta.current?.focus();
    });
  };

  const send = () => {
    const full = expandPills(text, pastes).trim();
    if (!full) return;
    if (!typeIntoTerminal(target.id, full)) return toast(t("commandBar.notRunning"));
    setText("");
    setPastes([]);
    drafts.delete(target.id);
    close();
  };

  const onKey = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    e.stopPropagation();
    if (sugg.length && trigger) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        return setSi((i) => (i + (e.key === "ArrowDown" ? 1 : sugg.length - 1)) % sugg.length);
      }
      if (e.key === "Enter" || e.key === "Tab") {
        e.preventDefault();
        return accept(sugg[si]!);
      }
      if (e.key === "Escape") {
        e.preventDefault();
        return setTrigger(null);
      }
    }
    if (e.key === "Escape") return close();
    if (!text) {
      const seq = e.ctrlKey && e.key.toLowerCase() === "c" ? "\x03" : !e.shiftKey && !e.ctrlKey && !e.altKey ? PASS[e.key] : undefined;
      if (seq) {
        e.preventDefault();
        return sendKeys(target.id, seq);
      }
    }
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      send();
    }
  };

  const [attached, setAttached] = useState<string[]>([]);
  const insert = (str: string) => {
    const caret = ta.current?.selectionStart ?? text.length;
    setText(text.slice(0, caret) + str + text.slice(ta.current?.selectionEnd ?? caret));
  };
  /** Imagem colada vira arquivo em ~/.orch e o caminho entra no texto (os CLIs leem imagens por caminho). */
  const pasteImage = async (blob: Blob) => {
    const ext = blob.type.split("/")[1]?.replace("jpeg", "jpg") || "png";
    const base64 = await new Promise<string>((ok, err) => {
      const r = new FileReader();
      r.onload = () => ok(String(r.result).replace(/^data:[^,]*,/, ""));
      r.onerror = () => err(r.error);
      r.readAsDataURL(blob);
    });
    const abs = await invoke<string>("storage_write_bytes", { path: `workspaces/${target.wsId}/pastes/${new Date().toISOString().replace(/[:.]/g, "-")}.${ext}`, base64 });
    setAttached((f) => [...f, abs]);
    insert(`${quotePath(abs)} `);
  };
  const onDrop = (e: React.DragEvent) => {
    const path = e.dataTransfer.getData("text/plain");
    if (!path) return;
    e.preventDefault();
    setAttached((f) => [...f, path]);
    insert(`${quotePath(path)} `);
  };

  const onPaste = (e: React.ClipboardEvent) => {
    const img = [...e.clipboardData.items].find((i) => i.type.startsWith("image/"))?.getAsFile();
    if (img && isTauri) {
      e.preventDefault();
      void pasteImage(img).catch((err) => toast(String(err)));
      return;
    }
    const s = e.clipboardData.getData("text/plain");
    if (!isBigPaste(s)) return;
    e.preventDefault();
    const n = pastes.length + 1;
    setPastes([...pastes, s]);
    const caret = ta.current?.selectionStart ?? text.length;
    setText(text.slice(0, caret) + pillToken(n, s) + text.slice(ta.current?.selectionEnd ?? caret));
  };

  const savePrompt = async () => {
    const body = expandPills(text, pastes).trim();
    if (!body) return;
    const name = (await promptDialog(t("composer.saveName")))?.trim();
    if (!name) return;
    useApp.setState((s) => ({ prompts: [...(s.prompts ?? []), { id: crypto.randomUUID(), name, text: body }] }));
    toast(t("composer.saved", { name }));
  };

  return (
    <div role="dialog" aria-label={t("composer.title", { name: title })} className="fixed bottom-6 left-1/2 -translate-x-1/2 z-40 w-[min(720px,92vw)] rounded-lg border border-signal/50 bg-surface shadow-2xl">
      <div className="flex items-center gap-2 h-8 px-3 border-b border-line text-2xs text-fg-3">
        <span className="truncate">{t("composer.title", { name: title })}</span>
        <span className="ml-auto">{t("composer.hint")}</span>
        <button type="button" aria-label={t("common.close")} onClick={close} className="hover:text-fg">
          <X size={13} />
        </button>
      </div>
      {trigger && sugg.length > 0 && (
        <div role="listbox" className="absolute bottom-full mb-1 left-3 w-80 max-h-60 overflow-y-auto rounded-md border border-line bg-surface shadow-xl py-1">
          {sugg.map((s, i) => (
            <button key={s.label + i} type="button" role="option" aria-selected={i === si} onMouseDown={(e) => (e.preventDefault(), accept(s))} className={cx("w-full px-2 h-7 text-left text-xs truncate", i === si && "bg-surface-2")}>
              {trigger.ch}
              {s.label}
            </button>
          ))}
        </div>
      )}
      <textarea
        ref={ta}
        autoFocus
        value={text}
        rows={Math.min(12, Math.max(3, text.split("\n").length))}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={onKey}
        onPaste={onPaste}
        onDrop={onDrop}
        placeholder={t("composer.placeholder")}
        aria-label={t("composer.placeholder")}
        className="w-full resize-none bg-transparent px-3 py-2 text-sm text-fg outline-none font-mono"
      />
      <div className="flex items-center gap-2 px-2 pb-2">
        {pastes.length > 0 && <span className="text-2xs text-fg-3">{t("composer.pills", { n: pastes.length })}</span>}
        {attached.filter((f) => text.includes(f)).map((f) =>
          /\.(png|jpe?g|gif|webp)$/i.test(f) ? (
            <img key={f} src={fileUrl(f)} alt={basename(f)} className="h-8 w-10 object-cover rounded-sm border border-line -rotate-3 shadow" />
          ) : (
            <span key={f} className="h-6 px-2 flex items-center rounded-full bg-surface-2 text-2xs text-fg-2 max-w-40 truncate">{basename(f)}</span>
          ),
        )}
        <span className="flex-1" />
        <button type="button" onClick={() => void savePrompt()} className="h-7 px-2 flex items-center gap-1 rounded-md text-xs text-fg-2 hover:bg-surface-2">
          <Bookmark size={12} /> {t("composer.save")}
        </button>
        <button type="button" onClick={send} disabled={!text.trim()} className="h-7 px-3 flex items-center gap-1 rounded-md bg-signal text-on-signal text-xs font-semibold disabled:opacity-50">
          <Send size={12} /> {t("composer.send")}
        </button>
      </div>
    </div>
  );
}
