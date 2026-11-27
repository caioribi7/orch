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
import { Terminal, type ITheme } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import { SearchAddon } from "@xterm/addon-search";
import { WebLinksAddon } from "@xterm/addon-web-links";
import { WebglAddon } from "@xterm/addon-webgl";
import "@xterm/xterm/css/xterm.css";
import { create } from "zustand";
import i18n from "@/core/i18n";
import type { CanvasNode, Id, TerminalConfig } from "@/core/model";
import { isTauri, storageRoot, writeText } from "@/core/storage";
import { useApp } from "@/state/appStore";
import { useCanvas } from "@/state/canvasStore";
import { AttentionTracker, QUIET_MS } from "./attention";
import { defaultShell } from "./presets";
import { findRole } from "./roles";
import { smartCopy } from "./text";

export type TermState = "idle" | "starting" | "running" | "exited" | "error";

export interface TermStatus {
  wsId: Id;
  state: TermState;
  attention: boolean;
  exitCode?: number | null;
  error?: string;
}

/** Estado observável pela interface (o resto fica no registro abaixo). */
export const useTerminals = create<{ status: Record<Id, TermStatus>; lifted: Id | null }>()(() => ({
  status: {},
  lifted: null,
}));

const setStatus = (id: Id, patch: Partial<TermStatus>) =>
  useTerminals.setState((s) => {
    const cur = s.status[id];
    if (!cur) return {};
    return { status: { ...s.status, [id]: { ...cur, ...patch } } };
  });

interface Session {
  id: Id;
  wsId: Id;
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
}

const sessions = new Map<Id, Session>();
/**
 * Ao carregar a interface, processos de uma carga anterior (ex.: recarregar a janela) não têm mais
 * dono: encerramos todos antes do primeiro spawn.
 */
const ptyReady: Promise<unknown> = isTauri ? invoke("pty_reset").catch(() => {}) : Promise.resolve();
/** Navegadores limitam ~16 contextos WebGL; acima disso o xterm usa o renderizador DOM. */
const MAX_WEBGL = 12;
let webglCount = 0;

function cssVar(name: string) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

export function xtermTheme(): ITheme {
  const light = document.documentElement.dataset.theme === "light";
  return {
    background: cssVar("--orch-node") || "#14111b",
    foreground: cssVar("--orch-fg") || "#f6f2ff",
    cursor: cssVar("--orch-signal") || "#2ee6ff",
    cursorAccent: cssVar("--orch-node") || "#14111b",
    selectionBackground: light ? "#d1166f40" : "#ff3ea555",
    black: light ? "#1d1a26" : "#221d30",
    red: "#ff5470",
    green: light ? "#14945f" : "#3ddc97",
    yellow: light ? "#a87b00" : "#ffd23f",
    blue: light ? "#3557d6" : "#5b8cff",
    magenta: light ? "#d1166f" : "#ff3ea5",
    cyan: light ? "#007f99" : "#2ee6ff",
    white: light ? "#6b6584" : "#c2bcd6",
    brightBlack: "#8a82a3",
    brightRed: "#ff7a90",
    brightGreen: "#6ff0b8",
    brightYellow: "#ffe27a",
    brightBlue: "#8aaeff",
    brightMagenta: "#ff7cc2",
    brightCyan: "#7ff0ff",
    brightWhite: light ? "#0b0a10" : "#f6f2ff",
  };
}

/** Reaplica o tema em todos os terminais (chamado quando o tema do app muda). */
export function refreshTerminalThemes() {
  const theme = xtermTheme();
  for (const s of sessions.values()) s.term.options.theme = theme;
}

function nodeOf(s: Pick<Session, "id" | "wsId">): CanvasNode | undefined {
  return useCanvas.getState().canvases[s.wsId]?.doc.nodes[s.id];
}

function create_(id: Id, wsId: Id, cfg: TerminalConfig): Session {
  const term = new Terminal({
    fontFamily: '"JetBrains Mono Variable", "JetBrains Mono", Consolas, monospace',
    fontSize: cfg.fontSize,
    lineHeight: 1.15,
    cursorBlink: true,
    allowProposedApi: true,
    scrollback: 10_000,
    theme: xtermTheme(),
    macOptionIsMeta: true,
    rightClickSelectsWord: false,
  });
  const fit = new FitAddon();
  const search = new SearchAddon();
  term.loadAddon(fit);
  term.loadAddon(search);
  term.loadAddon(
    new WebLinksAddon((e, uri) => {
      // Ctrl/⌘+clique abre o link no navegador padrão (portal embutido no passo 7).
      if (!(e.ctrlKey || e.metaKey)) return;
      if (isTauri) void import("@tauri-apps/plugin-opener").then((m) => m.openUrl(uri));
      else window.open(uri, "_blank", "noopener");
    }),
  );
  const host = document.createElement("div");
  host.className = "orch-term-host";
  host.style.cssText = "position:absolute;inset:0;";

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
      scheduleQuiet(s);
    }
    markSeen(s);
    if (s.spawned && isTauri) void invoke("pty_write", { id, data }).catch(() => {});
  });
  term.onResize(({ cols, rows }) => {
    if (s.spawned && isTauri) void invoke("pty_resize", { id, cols, rows }).catch(() => {});
  });
  term.textarea?.addEventListener("focus", () => markSeen(s));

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
    const focused = document.activeElement === s.term.textarea;
    if (!focused && s.attention.needsAttention(Date.now())) setStatus(s.id, { attention: true });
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
  // Ctrl+C com texto selecionado copia (como no Windows Terminal); sem seleção vai para o processo.
  if (mod && !e.shiftKey && e.key.toLowerCase() === "c" && s.term.hasSelection()) {
    void navigator.clipboard?.writeText(s.term.getSelection());
    s.term.clearSelection();
    return false;
  }
  if (mod && e.shiftKey && e.key.toLowerCase() === "c") {
    void navigator.clipboard?.writeText(smartCopy(s.term.getSelection()));
    return false;
  }
  if (mod && e.shiftKey && e.key.toLowerCase() === "v") {
    void navigator.clipboard?.readText().then((t) => s.term.paste(t));
    return false;
  }
  if (mod && !e.shiftKey && e.key.toLowerCase() === "f") {
    window.dispatchEvent(new CustomEvent("orch:term-search", { detail: s.id }));
    return false;
  }
  if (mod && !e.shiftKey && e.key.toLowerCase() === "k") {
    s.term.clear();
    return false;
  }
  if (mod && (e.key === "=" || e.key === "+" || e.key === "-" || e.key === "0")) {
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
  s.term.options.fontSize = size;
  refit(s);
  const c = useCanvas.getState().canvases[s.wsId];
  if (c) {
    useCanvas.getState().setDoc(s.wsId, {
      ...c.doc,
      nodes: { ...c.doc.nodes, [id]: { ...n, term: { ...n.term, fontSize: size } } },
    });
  }
}

async function spawnOptions(s: Session, cfg: TerminalConfig) {
  const ws = useApp.getState().workspaces.find((w) => w.id === s.wsId);
  const cwd = cfg.cwd || ws?.dir || "";
  const env: [string, string][] = [
    ["ORCH_TERMINAL_ID", s.id],
    ["ORCH_WORKSPACE", ws?.name ?? ""],
  ];
  const role = findRole(cfg.roleId);
  if (role) {
    const rel = `roles/${role.id}.md`;
    await writeText(rel, `# ${role.name}\n\n${role.instructions}\n`);
    const root = await storageRoot();
    env.push(["ORCH_ROLE", role.name], ["ORCH_ROLE_FILE", `${root}/${rel}`]);
  }
  const shell = await defaultShell();
  const isPwsh = /pwsh|powershell/i.test(shell);
  const t = cfg.env.target.trim();
  let program = shell;
  let args: string[] = isPwsh ? ["-NoLogo"] : [];
  switch (cfg.env.kind) {
    case "wsl":
      program = "wsl.exe";
      args = [...(t ? ["-d", t] : []), ...(cwd ? ["--cd", cwd] : [])];
      break;
    case "ssh":
      program = "ssh";
      args = ["-t", t];
      break;
    case "docker":
      program = "docker";
      args = ["exec", "-it", ...(cwd ? ["-w", cwd] : []), t, "sh", "-c", "command -v bash >/dev/null && exec bash -l || exec sh -l"];
      break;
  }
  return {
    program,
    args,
    cwd: cfg.env.kind === "local" || cfg.env.kind === "wsl" ? cwd : "",
    env,
    cols: s.term.cols,
    rows: s.term.rows,
  };
}

async function spawn(s: Session, cfg: TerminalConfig) {
  s.spawned = true;
  setStatus(s.id, { state: "starting", exitCode: undefined, error: undefined });
  if (!isTauri) {
    s.term.write(`\x1b[33m${i18n.t("terminal.browserOnly")}\x1b[0m\r\n`);
    setStatus(s.id, { state: "error", error: i18n.t("terminal.browserOnly") });
    return;
  }
  s.pendingCommand = cfg.command.trim();
  const onData = new Channel<ArrayBuffer>();
  let first = true;
  onData.onmessage = (buf) => {
    s.term.write(new Uint8Array(buf));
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
          void invoke("pty_write", { id: s.id, data: `${cmd}\r` });
        }, 350);
      }
    }
  };
  const onExit = new Channel<number | null>();
  onExit.onmessage = (code) => {
    s.spawned = false;
    s.term.write(`\r\n\x1b[90m${i18n.t("terminal.exited", { code: code ?? "?" })}\x1b[0m\r\n`);
    setStatus(s.id, { state: "exited", exitCode: code });
  };
  try {
    await ptyReady;
    const opts = await spawnOptions(s, cfg);
    await invoke("pty_spawn", { id: s.id, opts, onData, onExit });
  } catch (e) {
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
  const opts = { decorations: { activeMatchColorOverviewRuler: "#2ee6ff", matchOverviewRuler: "#ff3ea5" } };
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
    await invoke("pty_kill", { id }).catch(() => {});
    await new Promise((r) => setTimeout(r, 300));
  }
  s.spawned = false;
  s.term.reset();
  void spawn(s, cfg);
}

export function disposeTerminal(id: Id) {
  const s = sessions.get(id);
  if (!s) return;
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
    return { status, lifted: st.lifted === id ? null : st.lifted };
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
 * Mantém o registro coerente com o canvas: nó de terminal apagado → processo encerrado;
 * workspace apagado → todos os terminais dele encerrados.
 */
export function startTerminalJanitor() {
  return useCanvas.subscribe((st) => {
    for (const s of [...sessions.values()]) {
      const c = st.canvases[s.wsId];
      const wsExists = useApp.getState().workspaces.some((w) => w.id === s.wsId);
      if (!wsExists || (c && !c.doc.nodes[s.id])) disposeTerminal(s.id);
    }
  });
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
