/**
 * Modo chat de um terminal (Ctrl+J): a conversa com o agente como mensagens.
 * Cada envio vira um turno; a resposta é capturada do buffer quando o terminal pede atenção ou
 * fica quieto. Até 7 conversas por terminal em workspaces/<ws>/chat/<id>.json.
 * Esc interrompe o agente (manda Esc ao terminal); texto começando com "/" vai direto, sem turno.
 */
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { create } from "zustand";
import { MessageSquarePlus, Quote, Search, Trash2, X, Eraser } from "lucide-react";
import type { Id } from "@/core/model";
import { readJson, writeJson } from "@/core/storage";
import i18n from "@/core/i18n";
import { cx, confirmDialog } from "@/design/ui";
import { toast } from "@/design/ui/Toast";
import { useCanvas } from "@/state/canvasStore";
import { renderMarkdown } from "@/notes/markdown";
import { focusTerminal, typeIntoTerminal } from "@/terminals/sessions";
import { askTerminal, currentTerminal, sendKeys } from "./agentIO";
import { choicesIn, filesIn, fold } from "./pure";
import { FileText, FolderOpen, Copy as CopyIcon } from "lucide-react";
import { useApp } from "@/state/appStore";
import { isAbsolutePath } from "@/notes/noteStore";
import { join } from "@/code/git";
import { openFile } from "@/code/FileTreeBody";
import { quickLook } from "@/code/QuickLook";

/** Card de arquivo citado pelo agente: prévia, abrir, mostrar na pasta, copiar caminho; arrastar até o canvas. */
function FileCard({ path: p0, wsId }: { path: string; wsId: Id }) {
  const dir = useApp((s) => s.workspaces.find((w) => w.id === wsId)?.dir ?? "");
  const abs = isAbsolutePath(p0) || !dir ? p0 : join(dir, p0.replace(/^\.\//, ""));
  const name = p0.split(/[\\/]/).pop();
  const btn = "size-5 grid place-items-center rounded hover:text-signal";
  return (
    <div draggable onDragStart={(e) => e.dataTransfer.setData("text/plain", abs)} className="flex items-center gap-1.5 h-7 px-2 rounded-md bg-bg border border-line text-2xs">
      <FileText size={12} className="text-fg-3 shrink-0" aria-hidden />
      <button type="button" className="truncate flex-1 text-left hover:underline" title={abs} onClick={() => quickLook(abs)}>
        {name}
      </button>
      <button type="button" className={btn} aria-label={i18n.t("chat.file.open")} title={i18n.t("chat.file.open")} onClick={() => void openFile(abs)}>
        <FileText size={11} />
      </button>
      <button type="button" className={btn} aria-label={i18n.t("chat.file.folder")} title={i18n.t("chat.file.folder")} onClick={() => void openFile(abs.replace(/[\\/][^\\/]+$/, ""))}>
        <FolderOpen size={11} />
      </button>
      <button type="button" className={btn} aria-label={i18n.t("chat.file.copy")} title={i18n.t("chat.file.copy")} onClick={() => void navigator.clipboard.writeText(abs)}>
        <CopyIcon size={11} />
      </button>
    </div>
  );
}

interface Turn {
  id: string;
  role: "user" | "agent";
  text: string;
  at: number;
}
interface Thread {
  id: string;
  title: string;
  turns: Turn[];
}
interface ChatFile {
  active: number;
  threads: Thread[];
}

export const MAX_THREADS = 7;
/** Respostas que chegaram com o chat fechado (badge no header do terminal). */
export const useChatUnread = create<Record<Id, number>>()(() => ({}));

export function ChatBadge({ node }: { node: Id }) {
  const n = useChatUnread((s) => s[node] ?? 0);
  if (!n) return null;
  return (
    <span className="min-w-4 h-4 px-1 rounded-full bg-signal text-on-signal text-[10px] font-bold grid place-items-center" aria-label={i18n.t("chat.unread", { n })} title={i18n.t("chat.unread", { n })}>
      {n}
    </span>
  );
}

/** Histórico do chat de um terminal, para o agente reler (orch chat). */
export async function chatHistory(wsId: Id, id: Id, opt: { last?: number; sinceMs?: number } = {}): Promise<string> {
  const f = await readJson<ChatFile>(path(wsId, id));
  const all = (f?.threads ?? []).flatMap((th) => th.turns.map((x) => ({ ...x, thread: th.title }))).sort((a, b) => a.at - b.at);
  const picked = opt.sinceMs ? all.filter((x) => x.at >= opt.sinceMs!) : all.slice(-(opt.last ?? 10));
  return picked.map((x) => `[${new Date(x.at).toLocaleString()}] (${x.thread}) ${x.role === "user" ? "User" : "You"}: ${x.text}`).join("\n\n");
}
const path = (ws: Id, id: Id) => `workspaces/${ws}/chat/${id}.json`;
const newThread = (n: number): Thread => ({ id: crypto.randomUUID(), title: `#${n}`, turns: [] });

export const useChat = create<{ target: { id: Id; wsId: Id } | null }>()(() => ({ target: null }));
export function toggleChat() {
  if (useChat.getState().target) return useChat.setState({ target: null });
  const t = currentTerminal();
  if (!t) return toast(i18n.t("composer.noTerminal"));
  useChat.setState({ target: t });
  useChatUnread.setState({ [t.id]: 0 });
}

export function ChatHost() {
  const target = useChat((s) => s.target);
  return target ? <Chat key={target.id} target={target} /> : null;
}

function Chat({ target }: { target: { id: Id; wsId: Id } }) {
  const { t } = useTranslation();
  const [file, setFile] = useState<ChatFile | null>(null);
  const [input, setInput] = useState("");
  const [q, setQ] = useState("");
  const [working, setWorking] = useState(false);
  const abort = useRef<AbortController | null>(null);
  const end = useRef<HTMLDivElement>(null);
  const title = useCanvas((s) => s.canvases[target.wsId]?.doc.nodes[target.id]?.title ?? "");
  const close = () => {
    abort.current?.abort();
    useChat.setState({ target: null });
    focusTerminal(target.id);
  };

  useEffect(() => {
    void readJson<ChatFile>(path(target.wsId, target.id)).then((f) => setFile(f?.threads?.length ? f : { active: 0, threads: [newThread(1)] }));
    return () => abort.current?.abort();
  }, [target.id, target.wsId]);

  const save = (f: ChatFile) => {
    setFile(f);
    void writeJson(path(target.wsId, target.id), f);
  };
  const update = (fn: (th: Thread) => Thread) => {
    if (!file) return;
    save({ ...file, threads: file.threads.map((th, i) => (i === file.active ? fn(th) : th)) });
  };

  useEffect(() => end.current?.scrollIntoView({ block: "end" }), [file, working]);

  if (!file) return null;
  const thread = file.threads[file.active] ?? file.threads[0]!;
  const turns = q.trim() ? thread.turns.filter((x) => fold(x.text).includes(fold(q))) : thread.turns;

  const send = async (preset?: string) => {
    const text = (preset ?? input).trim();
    if (!text || working) return;
    if (!preset) setInput("");
    if (text.startsWith("/")) {
      typeIntoTerminal(target.id, text);
      return;
    }
    const user: Turn = { id: crypto.randomUUID(), role: "user", text, at: Date.now() };
    let cur: ChatFile = { ...file, threads: file.threads.map((th, i) => (i === file.active ? { ...th, title: th.turns.length ? th.title : text.slice(0, 40), turns: [...th.turns, user] } : th)) };
    save(cur);
    setWorking(true);
    abort.current = new AbortController();
    try {
      const reply = await askTerminal(target.id, text, abort.current.signal);
      const agent: Turn = { id: crypto.randomUUID(), role: "agent", text: reply || "…", at: Date.now() };
      cur = { ...cur, threads: cur.threads.map((th, i) => (i === cur.active ? { ...th, turns: [...th.turns, agent] } : th)) };
      // Chat fechado (ou em outro terminal) enquanto o agente trabalhava: grava direto e marca como não lida.
      if (useChat.getState().target?.id !== target.id) {
        void writeJson(path(target.wsId, target.id), cur);
        useChatUnread.setState((s) => ({ [target.id]: (s[target.id] ?? 0) + 1 }));
      } else save(cur);
    } catch (e) {
      if ((e as Error).message !== "aborted") toast(String((e as Error).message));
    } finally {
      setWorking(false);
    }
  };

  const addThread = () => {
    let threads = [...file.threads, newThread(file.threads.length + 1)];
    if (threads.length > MAX_THREADS) threads = threads.slice(-MAX_THREADS);
    save({ active: threads.length - 1, threads });
  };

  return (
    <aside role="dialog" aria-label={t("chat.title", { name: title })} className="fixed right-3 top-14 bottom-3 z-40 w-[min(440px,92vw)] flex flex-col rounded-lg border border-line bg-surface shadow-2xl">
      <header className="flex items-center gap-1 h-10 px-2 border-b border-line">
        <span className="text-sm font-semibold truncate flex-1 px-1">{title}</span>
        <button type="button" title={t("chat.newThread")} aria-label={t("chat.newThread")} onClick={addThread} className="size-7 grid place-items-center rounded-md hover:bg-surface-2">
          <MessageSquarePlus size={14} />
        </button>
        <button
          type="button"
          title={t("chat.clear")}
          aria-label={t("chat.clear")}
          onClick={() => void confirmDialog(t("chat.confirmClear"), { danger: true }).then((ok) => ok && update((th) => ({ ...th, turns: [] })))}
          className="size-7 grid place-items-center rounded-md hover:bg-surface-2"
        >
          <Eraser size={14} />
        </button>
        <button type="button" aria-label={t("common.close")} onClick={close} className="size-7 grid place-items-center rounded-md hover:bg-surface-2">
          <X size={14} />
        </button>
      </header>
      <div role="tablist" className="flex gap-1 px-2 py-1 overflow-x-auto border-b border-line">
        {file.threads.map((th, i) => (
          <button key={th.id} type="button" role="tab" aria-selected={i === file.active} onClick={() => save({ ...file, active: i })} className={cx("h-6 px-2 rounded-md text-2xs max-w-28 truncate shrink-0", i === file.active ? "bg-signal-soft text-signal" : "text-fg-3 hover:text-fg")}>
            {th.title}
          </button>
        ))}
      </div>
      <label className="flex items-center gap-1.5 mx-2 mt-2 h-7 px-2 rounded-md bg-bg border border-line text-fg-3 focus-within:border-signal">
        <Search size={12} aria-hidden />
        <input value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.stopPropagation()} placeholder={t("chat.search")} aria-label={t("chat.search")} className="flex-1 bg-transparent text-xs text-fg outline-none" />
      </label>
      <div className="flex-1 overflow-y-auto p-2 flex flex-col gap-2" aria-live="polite">
        {!turns.length && <p className="text-xs text-fg-3 p-2">{t("chat.empty")}</p>}
        {turns.map((x) => (
          <div key={x.id} className={cx("group relative max-w-[92%] rounded-lg px-3 py-2 text-sm", x.role === "user" ? "self-end bg-signal-soft text-fg" : "self-start bg-surface-2 text-fg")}>
            {x.role === "agent" ? <div className="orch-md text-sm break-words [&_pre]:overflow-x-auto" dangerouslySetInnerHTML={{ __html: renderMarkdown(x.text) }} /> : <p className="whitespace-pre-wrap break-words">{x.text}</p>}
            {x.role === "agent" && x === thread.turns[thread.turns.length - 1] && !working && (
              <div className="flex flex-wrap gap-1 mt-2">
                {choicesIn(x.text).map((c, i) => (
                  <button key={i} type="button" onClick={() => void send(`${i + 1}. ${c}`)} className="h-6 px-2 rounded-full border border-signal/50 text-2xs text-signal hover:bg-signal-soft">
                    {i + 1}. {c}
                  </button>
                ))}
              </div>
            )}
            {x.role === "agent" && filesIn(x.text).length > 0 && (
              <div className="flex flex-col gap-1 mt-2">
                {filesIn(x.text).map((f) => (
                  <FileCard key={f} path={f} wsId={target.wsId} />
                ))}
              </div>
            )}
            <div className="absolute -top-3 right-1 hidden group-hover:flex gap-0.5 rounded-md border border-line bg-surface p-0.5">
              <button type="button" aria-label={t("chat.quote")} title={t("chat.quote")} onClick={() => setInput((v) => `${x.text.split("\n").map((l) => `> ${l}`).join("\n")}\n\n${v}`)} className="size-5 grid place-items-center hover:text-signal">
                <Quote size={11} />
              </button>
              <button type="button" aria-label={t("common.delete")} title={t("common.delete")} onClick={() => update((th) => ({ ...th, turns: th.turns.filter((y) => y.id !== x.id) }))} className="size-5 grid place-items-center hover:text-danger">
                <Trash2 size={11} />
              </button>
            </div>
          </div>
        ))}
        {working && <p className="self-start text-xs text-signal animate-pulse">{t("chat.working")}</p>}
        <div ref={end} />
      </div>
      <textarea
        autoFocus
        value={input}
        rows={3}
        onChange={(e) => setInput(e.target.value)}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === "Escape") {
            e.preventDefault();
            if (working) {
              sendKeys(target.id, "\x1b");
              abort.current?.abort();
            } else close();
          } else if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            void send();
          }
        }}
        placeholder={t("chat.placeholder")}
        aria-label={t("chat.placeholder")}
        className="m-2 resize-none rounded-md bg-bg border border-line px-2 py-1.5 text-sm outline-none focus:border-signal"
      />
    </aside>
  );
}
