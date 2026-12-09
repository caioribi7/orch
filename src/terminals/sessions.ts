/**
 * Registro de terminais vivos. Fica FORA do React de propósito:
 * - o xterm e o processo continuam rodando quando o nó sai da tela ou você troca de workspace;
 * - o nó só "empresta" o elemento do xterm (`attach`/`detach`).
 *
 * Fluxo de um terminal:
 *   attach(nó) → cria o xterm → pty_spawn (Rust) → bytes chegam pelo Channel → term.write
 *   teclado → term.onData → pty_write;  tamanho → fit → pty_resize;  processo sai → on_exit
 */
import { Channel, invoke } from "@tauri-apps/api/core";
import { Terminal } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import { SearchAddon } from "@xterm/addon-search";
import { WebLinksAddon } from "@xterm/addon-web-links";
import { WebglAddon } from "@xterm/addon-webgl";
import "@xterm/xterm/css/xterm.css";
import { create } from "zustand";
import i18n from "@/core/i18n";
import { accountEnv, recordUsage } from "@/features/accounts";
import type { CanvasNode, Id, TerminalConfig } from "@/core/model";
import { isTauri, storageRoot, writeText } from "@/core/storage";
import { toast } from "@/design/ui/Toast";
import { useApp } from "@/state/appStore";
import { useCanvas } from "@/state/canvasStore";
import { AttentionTracker, QUIET_MS } from "./attention";
import { DROP_DIR, buildLaunch, buildTmuxKill, formatDroppedPaths, isPwsh, posixQuote } from "./launch";
import { notifyAttention } from "./notify";
import { defaultShell } from "./presets";
import { findRole, roleText } from "./roles";
import { smartCopy } from "./text";
import { bridgeEnv } from "@/bridge/listen";
import { resolveScheme } from "./themeStore";

export type TermState = "idle" | "starting" | "running" | "exited" | "error";

export interface TermStatus {
  wsId: Id;
  state: TermState;
  attention: boolean;
  exitCode?: number | null;
  error?: string;
}

/** Estado observável pela interface (o resto fica no registro abaixo). */
export const useTerminals = create<{
  status: Record<Id, TermStatus>;
  lifted: Id | null;
  docked: { id: Id; side: "left" | "right" } | null;
  /** Terminais descarregados (hibernados) nesta sessão do app → id do workspace. Mostram "acordar". */
  unloaded: Record<Id, Id>;
  /** Segurando Alt: mostra os números 1–9 nos terminais. */
  showNumbers: boolean;
}>()(() => ({ status: {}, lifted: null, docked: null, unloaded: {}, showNumbers: false }));

export const isWindowsHost = typeof navigator !== "undefined" && /Windows/i.test(navigator.userAgent);

const setStatus = (id: Id, patch: Partial<TermStatus>) =>
  useTerminals.setState((s) => {
    const cur = s.status[id];
    if (!cur) return {};
    return { status: { ...s.status, [id]: { ...cur, ...patch } } };
  });

interface Session {
  id: Id;
  wsId: Id;
  /** Trava de auto-scroll: a saída nova não move a tela. */
  scrollLock?: boolean;
  term: Terminal;
  fit: FitAddon;
  search: SearchAddon;
  host: HTMLDivElement;
  opened: boolean;
  spawned: boolean;
  webgl: WebglAddon | null;
  attention: AttentionTracker;
  quietTimer: number | undefined;
  resizeObs: ResizeObserver;
  pendingCommand: string;
  /** O shell é POSIX (bash/zsh/sh)? Muda aspas e atalhos. */
  posix: boolean;
  /** Número do lançamento atual do processo (ver `spawn`). */
  launch?: number;
}

const sessions = new Map<Id, Session>();
/**
 * Cada `spawn` recebe um número novo. Saída e "processo terminou" de um lançamento antigo são
 * ignorados: ao reiniciar, hibernar/acordar ou reabrir um terminal, o processo velho é morto (no
 * Windows isso sai com código 1) e o aviso dele chega até 1 s depois, quando o novo já está
 * rodando. Sem isso, o terminal vivo aparecia como "processo terminou (código 1)".
 */
let launchSeq = 0;
export const DEFAULT_SCROLLBACK = 10_000;
const fontStack = (f?: string) =>
  `${f?.trim() ? `"${f.trim()}", ` : ""}"JetBrains Mono Variable", "JetBrains Mono", "Cascadia Mono", Consolas, Menlo, monospace`;

/**
 * Ao carregar a interface, processos de uma carga anterior (ex.: recarregar a janela) não têm mais
 * dono: encerramos todos antes do primeiro spawn.
 */
const ptyReady: Promise<unknown> = isTauri ? invoke("pty_reset").catch(() => {}) : Promise.resolve();
/** Navegadores limitam ~16 contextos WebGL; acima disso o xterm usa o renderizador DOM. */
const MAX_WEBGL = 12;
let webglCount = 0;

function nodeOf(s: Pick<Session, "id" | "wsId">): CanvasNode | undefined {
  return useCanvas.getState().canvases[s.wsId]?.doc.nodes[s.id];
}

/** Reaplica tema e aparência em todos os terminais (ex.: o tema do app mudou). */
export function refreshTerminalThemes() {
  for (const x of sessions.values()) applyAppearance(x.id);
}

function create_(id: Id, wsId: Id, cfg: TerminalConfig): Session {
  const term = new Terminal({
    fontFamily: fontStack(cfg.fontFamily),
    fontSize: cfg.fontSize,
    lineHeight: 1.15,
    cursorBlink: true,
    allowProposedApi: true,
    scrollback: cfg.scrollback ?? DEFAULT_SCROLLBACK,
    theme: resolveScheme(cfg).theme,
    macOptionIsMeta: true,
    rightClickSelectsWord: false,
  });
  const fit = new FitAddon();
  const search = new SearchAddon();
  term.loadAddon(fit);
  term.loadAddon(search);
  term.loadAddon(
    new WebLinksAddon((e, uri) => {
      // Ctrl/⌘+clique abre no navegador padrão; Ctrl/⌘+Shift+clique abre num portal ligado ao terminal.
      if (!(e.ctrlKey || e.metaKey)) return;
      if (e.shiftKey) {
        void openInPortal(wsId, id, uri);
        return;
      }
      if (isTauri) void import("@tauri-apps/plugin-opener").then((m) => m.openUrl(uri));
      else window.open(uri, "_blank", "noopener");
    }),
  );
  const host = document.createElement("div");
  host.className = "orch-term-host";
  host.style.cssText = `position:absolute;inset:${cfg.padding ?? 8}px;`;

  const s: Session = {
    id,
    wsId,
    term,
    fit,
    search,
    host,
    opened: false,
    spawned: false,
    webgl: null,
    attention: new AttentionTracker(),
    quietTimer: undefined,
    resizeObs: new ResizeObserver(() => refit(s)),
    pendingCommand: "",
    posix: true,
  };

  term.attachCustomKeyEventHandler((e) => handleKey(s, e));
  // Copiar ao selecionar
  term.onSelectionChange(() => {
    const text = term.getSelection();
    if (text) void navigator.clipboard?.writeText(text).catch(() => {});
  });
  term.onData((data) => {
    if (data.includes("\r")) {
      s.attention.submit(Date.now());
  recordUsage(s.wsId, s.id);
      scheduleQuiet(s);
    }
    markSeen(s);
    if (s.spawned && isTauri) void invoke("pty_write", { id, data }).catch(() => {});
  });
  term.onResize(({ cols, rows }) => {
    if (s.spawned && isTauri) void invoke("pty_resize", { id, cols, rows }).catch(() => {});
  });
  term.textarea?.addEventListener("focus", () => markSeen(s));
  // Colar imagem (print) no terminal: grava em ~/.orch e manda o caminho ao agente,
  // do mesmo jeito que soltar um arquivo. Texto continua com o colar normal do xterm.
  s.host.addEventListener(
    "paste",
    (e) => {
      const data = e.clipboardData;
      const image = Array.from(data?.files ?? []).find((f) => f.type.startsWith("image/"));
      if (!image || data?.getData("text/plain") || !isTauri) return;
      e.preventDefault();
      e.stopPropagation();
      void pasteImage(s, image);
    },
    true,
  );

  useTerminals.setState((st) => ({ status: { ...st.status, [id]: { wsId, state: "idle", attention: false } } }));
  sessions.set(id, s);
  return s;
}

function markSeen(s: Session) {
  s.attention.seen();
  if (useTerminals.getState().status[s.id]?.attention) setStatus(s.id, { attention: false });
}

function scheduleQuiet(s: Session) {
  window.clearTimeout(s.quietTimer);
  s.quietTimer = window.setTimeout(() => {
    const focused = document.activeElement === s.term.textarea && document.hasFocus();
    if (!focused && s.attention.needsAttention(Date.now())) {
      setStatus(s.id, { attention: true });
      void notifyAttention(s.wsId, s.id);
    }
  }, QUIET_MS + 50);
}

function refit(s: Session) {
  if (!s.opened || !s.host.isConnected || s.host.clientWidth < 20 || s.host.clientHeight < 20) return;
  try {
    s.fit.fit();
  } catch {
    /* elemento sem tamanho durante animação: ignora */
  }
}

function handleKey(s: Session, e: KeyboardEvent): boolean {
  if (e.type !== "keydown") return true;
  const mod = e.ctrlKey || e.metaKey;
  const key = e.key.toLowerCase();
  // Atalhos do ORCH que funcionam dentro do terminal: o xterm ignora e o evento sobe para o App.
  if ((e.ctrlKey || e.metaKey) && e.key === "Tab") return false;
  if (e.altKey && !mod && /^Digit[1-9]$/.test(e.code)) return false;
  // Ctrl+C com texto selecionado copia (como no Windows Terminal); sem seleção vai para o processo.
  if (mod && !e.shiftKey && key === "c" && s.term.hasSelection()) {
    void navigator.clipboard?.writeText(s.term.getSelection());
    s.term.clearSelection();
    return false;
  }
  if (mod && e.shiftKey && key === "c") {
    void navigator.clipboard?.writeText(smartCopy(s.term.getSelection()));
    return false;
  }
  if (mod && e.shiftKey && key === "v") {
    void navigator.clipboard?.readText().then((t) => s.term.paste(t));
    return false;
  }
  // Ctrl+Backspace apaga a palavra anterior em shells POSIX (o PowerShell já trata sozinho).
  if (e.ctrlKey && e.key === "Backspace" && s.posix) {
    if (s.spawned && isTauri) void invoke("pty_write", { id: s.id, data: "\x17" });
    return false;
  }
  if (mod && !e.shiftKey && key === "f") {
    window.dispatchEvent(new CustomEvent("orch:term-search", { detail: s.id }));
    return false;
  }
  if (mod && !e.shiftKey && key === "k") {
    s.term.clear();
    return false;
  }
  if (mod && !e.altKey && (e.key === "=" || e.key === "+" || e.key === "-" || e.key === "0")) {
    const cur = nodeOf(s)?.term?.fontSize ?? 13;
    const next = e.key === "0" ? 13 : Math.min(28, Math.max(8, cur + (e.key === "-" ? -1 : 1)));
    setFontSize(s.id, next);
    return false;
  }
  return true;
}

export function setFontSize(id: Id, size: number) {
  const s = sessions.get(id);
  const n = s && nodeOf(s);
  if (!s || !n?.term) return;
  const c = useCanvas.getState().canvases[s.wsId];
  if (c) {
    useCanvas.getState().setDoc(s.wsId, {
      ...c.doc,
      nodes: { ...c.doc.nodes, [id]: { ...n, term: { ...n.term, fontSize: size } } },
    });
  }
  applyAppearance(id);
}

/** Aplica tema, fonte, padding e scrollback da configuração atual do nó (sem reiniciar). */
export function applyAppearance(id: Id) {
  const s = sessions.get(id);
  const cfg = s && nodeOf(s)?.term;
  if (!s || !cfg) return;
  const o = s.term.options;
  o.theme = resolveScheme(cfg).theme;
  o.fontSize = cfg.fontSize;
  o.fontFamily = fontStack(cfg.fontFamily);
  o.scrollback = cfg.scrollback ?? DEFAULT_SCROLLBACK;
  s.host.style.inset = `${cfg.padding ?? 8}px`;
  refit(s);
}

function clearTask(s: Session) {
  const c = useCanvas.getState().canvases[s.wsId];
  const n = c?.doc.nodes[s.id];
  if (c && n?.term?.task) useCanvas.getState().setDoc(s.wsId, { ...c.doc, nodes: { ...c.doc.nodes, [s.id]: { ...n, term: { ...n.term, task: undefined } } } });
}

async function spawnOptions(s: Session, cfg: TerminalConfig) {
  const ws = useApp.getState().workspaces.find((w) => w.id === s.wsId);
  const cwd = cfg.cwd || ws?.dir || "";
  const env: [string, string][] = [
    ["ORCH_TERMINAL_ID", s.id],
    ["ORCH_WORKSPACE", ws?.name ?? ""],
  ];
  // Ponte do ORCH (CLI `orch`): só no terminal local — WSL/SSH/Docker não enxergam 127.0.0.1 do app.
  if (cfg.env.kind === "local") env.push(...(await bridgeEnv(s.id)));
  const role = findRole(cfg.roleId);
  let roleFile: string | undefined;
  const text = roleText(role, cfg);
  if (text) {
    // Só o papel: um arquivo por papel. Com prompt próprio ou Lead: um arquivo por terminal.
    const rel = role && !cfg.prompt?.trim() && !cfg.lead ? `roles/${role.id}.md` : `roles/term-${s.id}.md`;
    await writeText(rel, text);
    roleFile = `${await storageRoot()}/${rel}`.replace(/\\/g, "/");
    env.push(["ORCH_ROLE", role?.name ?? (cfg.lead ? "Lead" : "")], ["ORCH_ROLE_FILE", roleFile]);
  }
  if (cfg.lead) env.push(["ORCH_LEAD", "1"]);
  env.push(...accountEnv(cfg.accountId));
  const shell = await defaultShell();
  s.posix = cfg.env.kind !== "local" || !isPwsh(shell);
  const l = buildLaunch(cfg, { id: s.id, shell, isWindows: isWindowsHost, cwd, roleFile });
  if (l.notice) s.term.write(`\x1b[33m${i18n.t(`terminal.notice.${l.notice}`)}\x1b[0m\r\n`);
  return {
    opts: { program: l.program, args: l.args, cwd: l.cwd, env, cols: s.term.cols, rows: s.term.rows },
    typeCommand: l.typeCommand,
  };
}

async function spawn(s: Session, cfg: TerminalConfig) {
  s.spawned = true;
  const launch = ++launchSeq;
  s.launch = launch;
  const current = () => s.launch === launch && sessions.get(s.id) === s;
  setStatus(s.id, { state: "starting", exitCode: undefined, error: undefined });
  if (!isTauri) {
    s.term.write(`\x1b[33m${i18n.t("terminal.browserOnly")}\x1b[0m\r\n`);
    setStatus(s.id, { state: "error", error: i18n.t("terminal.browserOnly") });
    return;
  }
  const onData = new Channel<ArrayBuffer>();
  let first = true;
  onData.onmessage = (buf) => {
    if (!current()) return;
    if (s.scrollLock) {
      const y = s.term.buffer.active.viewportY;
      s.term.write(new Uint8Array(buf), () => s.term.scrollToLine(y));
    } else s.term.write(new Uint8Array(buf));
    s.attention.output(Date.now());
    scheduleQuiet(s);
    if (first) {
      first = false;
      setStatus(s.id, { state: "running" });
      // Agente = shell + comando: digita o CLI quando o shell já respondeu.
      if (s.pendingCommand) {
        const cmd = s.pendingCommand;
        s.pendingCommand = "";
        window.setTimeout(() => {
          s.attention.submit(Date.now());
  recordUsage(s.wsId, s.id);
          void invoke("pty_write", { id: s.id, data: `${cmd}\r` });
        }, 350);
      }
    }
  };
  const onExit = new Channel<number | null>();
  onExit.onmessage = (code) => {
    if (!current()) return; // aviso de um processo antigo, já substituído
    s.spawned = false;
    s.term.write(`\r\n\x1b[90m${i18n.t("terminal.exited", { code: code ?? "?" })}\x1b[0m\r\n`);
    setStatus(s.id, { state: "exited", exitCode: code });
  };
  try {
    await ptyReady;
    const { opts, typeCommand } = await spawnOptions(s, cfg);
    s.pendingCommand = typeCommand;
    // A tarefa inicial vale só no primeiro início (reiniciar não repete a tarefa).
    if (cfg.task) clearTask(s);
    await invoke("pty_spawn", { id: s.id, opts, onData, onExit });
  } catch (e) {
    if (!current()) return;
    s.spawned = false;
    const msg = String(e);
    s.term.write(`\x1b[31m${msg}\x1b[0m\r\n`);
    setStatus(s.id, { state: "error", error: msg });
  }
}

/** Coloca o terminal dentro de `container` (criando e iniciando se preciso). */
export function attach(id: Id, wsId: Id, cfg: TerminalConfig, container: HTMLElement) {
  const s = sessions.get(id) ?? create_(id, wsId, cfg);
  container.appendChild(s.host);
  if (!s.opened) {
    s.term.open(s.host);
    s.opened = true;
    if (webglCount < MAX_WEBGL) {
      try {
        const gl = new WebglAddon();
        gl.onContextLoss(() => {
          gl.dispose();
          s.webgl = null;
          webglCount--;
        });
        s.term.loadAddon(gl);
        s.webgl = gl;
        webglCount++;
      } catch {
        /* sem WebGL: fica no renderizador DOM */
      }
    }
  }
  s.resizeObs.observe(s.host);
  refit(s);
  if (!s.spawned && useTerminals.getState().status[id]?.state !== "exited") void spawn(s, cfg);
  return s;
}

export function detach(id: Id, container: HTMLElement) {
  const s = sessions.get(id);
  if (!s || s.host.parentElement !== container) return;
  s.resizeObs.unobserve(s.host);
  container.removeChild(s.host);
}

export function focusTerminal(id: Id) {
  sessions.get(id)?.term.focus();
}

export function findInTerminal(id: Id, query: string, back = false) {
  const s = sessions.get(id);
  if (!s || !query) return false;
  const opts = { decorations: { activeMatchColorOverviewRuler: "#ffffff", matchOverviewRuler: "#8f8f8f" } };
  return back ? s.search.findPrevious(query, opts) : s.search.findNext(query, opts);
}

export function clearSearch(id: Id) {
  sessions.get(id)?.search.clearDecorations();
}

/** Reinicia o processo (depois de sair ou para aplicar nova configuração). */
export async function restart(id: Id) {
  const s = sessions.get(id);
  const cfg = s && nodeOf(s)?.term;
  if (!s || !cfg) return;
  if (s.spawned && isTauri) {
    s.launch = undefined;
    await invoke("pty_kill", { id }).catch(() => {});
    await new Promise((r) => setTimeout(r, 300));
  }
  s.spawned = false;
  s.term.reset();
  applyAppearance(id);
  void spawn(s, cfg);
}

export function disposeTerminal(id: Id, opts: { killPersistent?: boolean; cfg?: TerminalConfig } = {}) {
  const s = sessions.get(id);
  if (!s) return;
  // Nó apagado: a sessão tmux dele também vai embora (hibernar NÃO passa por aqui).
  const kill = opts.killPersistent && opts.cfg ? buildTmuxKill(opts.cfg, id) : null;
  if (kill && isTauri) void invoke("proc_run", { program: kill.program, args: kill.args }).catch(() => {});
  window.clearTimeout(s.quietTimer);
  if (s.spawned && isTauri) void invoke("pty_kill", { id }).catch(() => {});
  s.resizeObs.disconnect();
  if (s.webgl) webglCount--;
  s.term.dispose();
  s.host.remove();
  sessions.delete(id);
  useTerminals.setState((st) => {
    const status = { ...st.status };
    delete status[id];
    return {
      status,
      lifted: st.lifted === id ? null : st.lifted,
      docked: st.docked?.id === id ? null : st.docked,
    };
  });
}

/** Terminais pedindo atenção, na ordem de workspaces da sidebar. */
export function attentionList(): { id: Id; wsId: Id }[] {
  const st = useTerminals.getState().status;
  const order = useApp.getState().workspaces.map((w) => w.id);
  return Object.entries(st)
    .filter(([, v]) => v.attention)
    .map(([id, v]) => ({ id, wsId: v.wsId }))
    .sort((a, b) => order.indexOf(a.wsId) - order.indexOf(b.wsId));
}

/**
 * Mantém o registro coerente com o canvas: nó de terminal apagado → processo (e sessão tmux)
 * encerrado; workspace apagado → todos os terminais dele encerrados.
 */
export function startTerminalJanitor() {
  const offApp = useApp.subscribe((st, prev) => {
    if (st.activeWorkspaceId && st.activeWorkspaceId !== prev.activeWorkspaceId) wakeWorkspace(st.activeWorkspaceId);
  });
  const offCanvas = useCanvas.subscribe((st, prev) => {
    for (const s of [...sessions.values()]) {
      const c = st.canvases[s.wsId];
      const wsExists = useApp.getState().workspaces.some((w) => w.id === s.wsId);
      if (!wsExists || (c && !c.doc.nodes[s.id])) {
        const cfg = prev.canvases[s.wsId]?.doc.nodes[s.id]?.term;
        disposeTerminal(s.id, { killPersistent: true, cfg });
      }
    }
    // Nó descarregado que foi apagado: esquece e encerra a sessão tmux dele, se houver.
    for (const [id, wsId] of Object.entries(useTerminals.getState().unloaded)) {
      const c = st.canvases[wsId];
      if (c && !c.doc.nodes[id]) {
        const kill = buildTmuxKill(prev.canvases[wsId]?.doc.nodes[id]?.term ?? ({} as TerminalConfig), id);
        if (kill && isTauri) void invoke("proc_run", { program: kill.program, args: kill.args }).catch(() => {});
        wakeTerminal(id);
      }
    }
  });
  return () => {
    offApp();
    offCanvas();
  };
}

/** Muda campos da configuração do terminal no canvas (com desfazer). */
export function patchTerm(wsId: Id, id: Id, patch: Partial<TerminalConfig>) {
  const c = useCanvas.getState().canvases[wsId];
  const n = c?.doc.nodes[id];
  if (!c || !n?.term) return;
  useCanvas.getState().commit(wsId, { ...c.doc, nodes: { ...c.doc.nodes, [id]: { ...n, term: { ...n.term, ...patch } } } });
}

export const setBlur = (wsId: Id, id: Id, on: boolean) => patchTerm(wsId, id, { blur: on });

/** Prende o terminal num painel lateral (null = solta). Sai do Lift se estava elevado. */
export function dockTerminal(id: Id, side: "left" | "right" | null) {
  useTerminals.setState((s) => ({
    docked: side ? { id, side } : null,
    lifted: s.lifted === id ? null : s.lifted,
  }));
}

// ---------- hibernação ----------

/** Descarrega um terminal: o processo para (a sessão tmux, se houver, continua viva). */
export function unloadTerminal(id: Id) {
  const s = sessions.get(id);
  if (!s) return;
  const wsId = s.wsId;
  disposeTerminal(id);
  useTerminals.setState((st) => ({ unloaded: { ...st.unloaded, [id]: wsId } }));
}

export function wakeTerminal(id: Id) {
  useTerminals.setState((st) => {
    const unloaded = { ...st.unloaded };
    delete unloaded[id];
    return { unloaded };
  });
}

/** Hiberna um workspace: descarrega todos os terminais dele. Abrir o workspace de novo acorda tudo. */
export function hibernateWorkspace(wsId: Id) {
  for (const s of [...sessions.values()]) if (s.wsId === wsId) unloadTerminal(s.id);
}

/** Acorda os terminais descarregados de um workspace (chamado ao abri-lo). */
export function wakeWorkspace(wsId: Id) {
  useTerminals.setState((st) => {
    const unloaded = Object.fromEntries(Object.entries(st.unloaded).filter(([, w]) => w !== wsId));
    return Object.keys(unloaded).length === Object.keys(st.unloaded).length ? {} : { unloaded };
  });
}

/** Quantos terminais estão carregados (processo vivo) num workspace. */
export function loadedCount(status: Record<Id, TermStatus>, wsId: Id) {
  return Object.values(status).filter((v) => v.wsId === wsId && (v.state === "running" || v.state === "starting")).length;
}

// ---------- arquivos soltos no terminal ----------

/**
 * Cola caminhos de arquivos soltos no terminal. Em SSH/Docker envia antes os arquivos para
 * /tmp/orch-drops/ (scp / docker cp) e cola o caminho remoto.
 */
export async function dropPaths(id: Id, paths: string[]) {
  const s = sessions.get(id);
  const cfg = s && nodeOf(s)?.term;
  if (!s || !cfg || !paths.length || !isTauri) return;
  const shell = await defaultShell();
  const t = cfg.env.target.trim();
  const base = (p: string) => p.split(/[\\/]/).pop() ?? "arquivo";
  const remote = cfg.env.kind === "ssh" || cfg.env.kind === "docker";
  type Out = { code: number | null; stderr: string };
  try {
    if (cfg.env.kind === "ssh") {
      await invoke("proc_run", { program: "ssh", args: [t, `mkdir -p ${DROP_DIR}`] });
      for (const p of paths) {
        const r = await invoke<Out>("proc_run", { program: "scp", args: ["-q", p, `${t}:${DROP_DIR}/`] });
        if (r.code !== 0) throw new Error(r.stderr || "scp");
      }
    } else if (cfg.env.kind === "docker") {
      await invoke("proc_run", { program: "docker", args: ["exec", t, "mkdir", "-p", DROP_DIR] });
      for (const p of paths) {
        const r = await invoke<Out>("proc_run", { program: "docker", args: ["cp", p, `${t}:${DROP_DIR}/`] });
        if (r.code !== 0) throw new Error(r.stderr || "docker cp");
      }
    }
  } catch (e) {
    s.term.write(`\r\n\x1b[31m${i18n.t("terminal.dropFailed")}: ${String(e)}\x1b[0m\r\n`);
    return;
  }
  const text = remote
    ? paths.map((p) => posixQuote(`${DROP_DIR}/${base(p)}`)).join(" ")
    : formatDroppedPaths(paths, cfg, { shell, isWindows: isWindowsHost });
  if (s.spawned) void invoke("pty_write", { id, data: `${text} ` });
  s.term.focus();
}

/** Ordem de leitura dos terminais de um workspace (para badges 1–9 e Ctrl+Tab no Lift). */
export function terminalOrder(wsId: Id): Id[] {
  const doc = useCanvas.getState().canvases[wsId]?.doc;
  if (!doc) return [];
  return Object.values(doc.nodes)
    .filter((n) => n.kind === "terminal" && n.term)
    .sort((a, b) => a.y - b.y || a.x - b.x)
    .map((n) => n.id);
}

/** Depuração (só usado pelo __orch em modo dev): texto visível do buffer do terminal. */
export function debugBuffer(id: Id): string[] {
  const s = sessions.get(id);
  if (!s) return [];
  const b = s.term.buffer.active;
  const out: string[] = [];
  for (let i = 0; i < b.length; i++) {
    const l = b.getLine(i)?.translateToString(true);
    if (l) out.push(l);
  }
  return out;
}

/** Linhas visíveis agora (para exportar o canvas como imagem: o WebGL não entra na captura). */
export function visibleLines(
  id: Id,
): { lines: string[]; fontFamily: string; fontSize: number; background?: string; foreground?: string } | null {
  const s = sessions.get(id);
  if (!s) return null;
  const b = s.term.buffer.active;
  const lines: string[] = [];
  for (let i = b.viewportY; i < b.viewportY + s.term.rows; i++) lines.push(b.getLine(i)?.translateToString(true) ?? "");
  const o = s.term.options;
  return { lines, fontFamily: o.fontFamily ?? "monospace", fontSize: o.fontSize ?? 13, background: o.theme?.background, foreground: o.theme?.foreground };
}

async function pasteImage(s: Session, blob: Blob) {
  const ext = blob.type === "image/jpeg" ? "jpg" : blob.type === "image/gif" ? "gif" : blob.type === "image/webp" ? "webp" : "png";
  const base64 = await new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).replace(/^data:[^,]*,/, ""));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
  const rel = `workspaces/${s.wsId}/pastes/${new Date().toISOString().replace(/[:.]/g, "-")}.${ext}`;
  try {
    const abs = await invoke<string>("storage_write_bytes", { path: rel, base64 });
    await dropPaths(s.id, [abs]);
  } catch (err) {
    toast(i18n.t("terminal.pasteImageFailed", { error: String(err) }));
  }
}

/**
 * Escreve uma mensagem no terminal como se fosse colada (bracketed paste) e aperta Enter.
 * Usado pela ponte para entregar mensagens entre agentes. Devolve false se o processo não está vivo.
 */
export function typeIntoTerminal(id: Id, text: string): boolean {
  const s = sessions.get(id);
  if (!s?.spawned || !isTauri) return false;
  // Tira marcadores de colagem do próprio texto (senão ele "fecharia" a colagem antes da hora).
  const clean = text.split("\x1b[200~").join("").split("\x1b[201~").join("").replace(/\r?\n/g, "\r");
  s.attention.submit(Date.now());
  recordUsage(s.wsId, s.id);
  scheduleQuiet(s);
  void invoke("pty_write", { id, data: `\x1b[200~${clean}\x1b[201~` }).then(() =>
    window.setTimeout(() => void invoke("pty_write", { id, data: "\r" }).catch(() => {}), 150),
  );
  return true;
}

/** Liga/desliga a trava de auto-scroll do terminal. Devolve o novo estado. */
export function toggleScrollLock(id: Id): boolean {
  const s = sessions.get(id);
  if (!s) return false;
  s.scrollLock = !s.scrollLock;
  toast(i18n.t(s.scrollLock ? "terminal.scrollLocked" : "terminal.scrollUnlocked"));
  return s.scrollLock;
}

async function openInPortal(wsId: Id, from: Id, url: string) {
  const { addLinkedNode } = await import("@/canvas/cables/actions");
  const { setPortal } = await import("@/features/PortalBody");
  const node = addLinkedNode(wsId, from, "portal", url.replace(/^https?:\/\//, "").slice(0, 40));
  if (node) setPortal(wsId, node.id, { url });
}
