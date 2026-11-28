/**
 * Computer Use: agentes operam outros apps do computador (desligado por padrão).
 *
 * Cada ação passa por:
 *  1. Configurações → Computer Use ligado;
 *  2. aprovação do usuário por agente + app (Permitir / 1 hora / Negar);
 *  3. fila por app (uma ação de cada vez) e "Parar tudo" (botão na barra ou Esc 3× no ORCH).
 *
 * Sem helper nativo: usa as ferramentas do próprio SO, chamadas sem shell, com argumentos separados.
 * - Windows: PowerShell (user32 para o mouse, SendKeys para o teclado, System.Drawing para a tela);
 * - macOS: osascript (System Events; precisa de permissão de Acessibilidade) e screencapture;
 * - Linux (X11): xdotool, wmctrl e ImageMagick `import`. No Wayland essas ferramentas não funcionam.
 */
import { create } from "zustand";
import type { Id } from "@/core/model";
import { storageRoot } from "@/core/storage";
import { useApp } from "@/state/appStore";
import { join, run } from "@/code/git";
import { hostOs } from "@/portal/browser";

type Os = "windows" | "mac" | "linux";
export type Cmd = { program: string; args: string[] };

const ps = (script: string): Cmd => ({ program: "powershell", args: ["-NoProfile", "-NonInteractive", "-Command", script] });
const q = (s: string) => `'${s.replace(/'/g, "''")}'`; // string literal do PowerShell
const asq = (s: string) => `"${s.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`; // string do AppleScript
const osa = (script: string): Cmd => ({ program: "osascript", args: ["-e", script] });

/** SendKeys trata + ^ % ~ ( ) { } [ ] como especiais: cada um vai entre chaves. */
export const sendKeysEscape = (s: string) => s.replace(/[+^%~(){}[\]]/g, (c) => `{${c}}`);

const WIN_KEYS: Record<string, string> = { enter: "{ENTER}", tab: "{TAB}", esc: "{ESC}", escape: "{ESC}", backspace: "{BACKSPACE}", delete: "{DELETE}", up: "{UP}", down: "{DOWN}", left: "{LEFT}", right: "{RIGHT}", home: "{HOME}", end: "{END}", space: " " };
const MAC_CODES: Record<string, number> = { enter: 36, return: 36, tab: 48, esc: 53, escape: 53, backspace: 51, delete: 117, up: 126, down: 125, left: 123, right: 124, space: 49 };

/** "ctrl+shift+s" → SendKeys "^+s". */
export function winCombo(combo: string): string {
  const parts = combo.toLowerCase().split("+");
  const key = parts.pop()!;
  const mods = parts.map((m) => (m === "ctrl" || m === "control" ? "^" : m === "shift" ? "+" : m === "alt" ? "%" : "")).join("");
  return mods + (WIN_KEYS[key] ?? (key.length === 1 ? sendKeysEscape(key) : `{${key.toUpperCase()}}`));
}

export function macCombo(combo: string): string {
  const parts = combo.toLowerCase().split("+");
  const key = parts.pop()!;
  const using = parts.map((m) => (m === "cmd" || m === "command" || m === "meta" ? "command down" : m === "ctrl" || m === "control" ? "control down" : m === "shift" ? "shift down" : m === "alt" || m === "option" ? "option down" : "")).filter(Boolean);
  const u = using.length ? ` using {${using.join(", ")}}` : "";
  return MAC_CODES[key] != null ? `tell application "System Events" to key code ${MAC_CODES[key]}${u}` : `tell application "System Events" to keystroke ${asq(key)}${u}`;
}

const WIN_MOUSE = `Add-Type -Namespace W -Name U -MemberDefinition '[DllImport("user32.dll")] public static extern bool SetCursorPos(int x,int y); [DllImport("user32.dll")] public static extern void mouse_event(int f,int x,int y,int d,int e);';`;

/** Comando de cada ação em cada SO (funções puras, testadas). */
export const commands = {
  apps(os: Os): Cmd {
    if (os === "windows") return ps("Get-Process | Where-Object { $_.MainWindowTitle } | ForEach-Object { $_.ProcessName + \"`t\" + $_.MainWindowTitle }");
    if (os === "mac") return osa('tell application "System Events" to get name of every process whose background only is false');
    return { program: "wmctrl", args: ["-l"] };
  },
  focus(os: Os, app: string): Cmd {
    if (os === "windows") return ps(`$p = Get-Process -Name ${q(app)} -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowTitle } | Select-Object -First 1; $t = if ($p) { $p.Id } else { ${q(app)} }; if (-not (New-Object -ComObject WScript.Shell).AppActivate($t)) { exit 1 }`);
    if (os === "mac") return osa(`tell application ${asq(app)} to activate`);
    return { program: "wmctrl", args: ["-a", app] };
  },
  snapshot(os: Os, file: string): Cmd {
    if (os === "windows")
      return ps(`Add-Type -AssemblyName System.Windows.Forms,System.Drawing; $b=[Windows.Forms.SystemInformation]::VirtualScreen; $m=New-Object Drawing.Bitmap $b.Width,$b.Height; $g=[Drawing.Graphics]::FromImage($m); $g.CopyFromScreen($b.Left,$b.Top,0,0,$m.Size); $m.Save(${q(file)}, [Drawing.Imaging.ImageFormat]::Png)`);
    if (os === "mac") return { program: "screencapture", args: ["-x", file] };
    return { program: "import", args: ["-window", "root", file] };
  },
  click(os: Os, x: number, y: number, double = false): Cmd {
    const [X, Y] = [Math.round(x), Math.round(y)];
    if (os === "windows") return ps(`${WIN_MOUSE} [W.U]::SetCursorPos(${X},${Y}); 1..${double ? 2 : 1} | ForEach-Object { [W.U]::mouse_event(2,0,0,0,0); [W.U]::mouse_event(4,0,0,0,0) }`);
    if (os === "mac") return osa(`tell application "System Events" to click at {${X}, ${Y}}`);
    return { program: "xdotool", args: ["mousemove", String(X), String(Y), "click", ...(double ? ["--repeat", "2"] : []), "1"] };
  },
  type(os: Os, text: string): Cmd {
    if (os === "windows") return ps(`Add-Type -AssemblyName System.Windows.Forms; [Windows.Forms.SendKeys]::SendWait(${q(sendKeysEscape(text))})`);
    if (os === "mac") return osa(`tell application "System Events" to keystroke ${asq(text)}`);
    return { program: "xdotool", args: ["type", "--delay", "15", "--", text] };
  },
  key(os: Os, combo: string): Cmd {
    if (os === "windows") return ps(`Add-Type -AssemblyName System.Windows.Forms; [Windows.Forms.SendKeys]::SendWait(${q(winCombo(combo))})`);
    if (os === "mac") return osa(macCombo(combo));
    return { program: "xdotool", args: ["key", combo.replace(/\bcmd\b/g, "super")] };
  },
};

// ---------- aprovação, fila e parada ----------

export type Decision = "allow" | "hour" | "deny";
interface Request {
  agent: string;
  app: string;
  resolve: (d: Decision) => void;
}

export const useComputer = create<{
  requests: Request[];
  /** agente (id do terminal) → app que ele está usando agora. */
  active: Record<Id, { name: string; app: string; since: number }>;
}>()(() => ({ requests: [], active: {} }));

const grants = new Map<string, number>(); // "agente|app" → validade (ms)
const queues = new Map<string, Promise<unknown>>();
let epoch = 0; // muda a cada "Parar tudo": ações na fila antiga são canceladas

const key = (agent: Id, app: string) => `${agent}|${app.toLowerCase()}`;

export function stopAll() {
  epoch++;
  grants.clear();
  queues.clear();
  useComputer.setState({ active: {}, requests: [] });
}
export function revoke(agent: Id) {
  for (const k of [...grants.keys()]) if (k.startsWith(`${agent}|`)) grants.delete(k);
  useComputer.setState((s) => {
    const active = { ...s.active };
    delete active[agent];
    return { active };
  });
}

/** Pede (ou reaproveita) a aprovação do usuário para `agent` usar `app`. */
async function approve(agent: Id, name: string, app: string): Promise<void> {
  if (!useApp.getState().ui.computerUse) throw new Error("Computer Use is off. The user can turn it on in ORCH Settings → Computer Use.");
  const exp = grants.get(key(agent, app));
  if (exp && exp > Date.now()) return;
  const d = await new Promise<Decision>((resolve) => useComputer.setState((s) => ({ requests: [...s.requests, { agent: name, app, resolve }] })));
  if (d === "deny") throw new Error(`the user denied access to "${app}"`);
  grants.set(key(agent, app), d === "hour" ? Date.now() + 3600_000 : Number.POSITIVE_INFINITY);
}

export function answer(req: Request, d: Decision) {
  useComputer.setState((s) => ({ requests: s.requests.filter((r) => r !== req) }));
  req.resolve(d);
}

async function exec(c: Cmd): Promise<string> {
  const r = await run(c.program, c.args);
  if (r.code !== 0) throw new Error((r.stderr || r.stdout || `${c.program} failed`).trim());
  return r.stdout;
}

/** Roda `fn` na fila do app (uma ação por vez), se ninguém apertou "Parar tudo" no meio. */
function queued<T>(app: string, fn: () => Promise<T>): Promise<T> {
  const my = epoch;
  const prev = queues.get(app) ?? Promise.resolve();
  const next = prev.catch(() => {}).then(() => {
    if (my !== epoch) throw new Error("stopped by the user");
    return fn();
  });
  queues.set(app, next);
  return next;
}

const os = () => hostOs();

export async function listApps(): Promise<string> {
  return exec(commands.apps(os()));
}

/** Começa a usar um app: aprova, traz para frente e marca o agente como ativo. */
export async function useAppAs(agent: Id, name: string, app: string) {
  await approve(agent, name, app);
  await queued(app, () => exec(commands.focus(os(), app)));
  useComputer.setState((s) => ({ active: { ...s.active, [agent]: { name, app, since: Date.now() } } }));
}

function current(agent: Id): string {
  const a = useComputer.getState().active[agent];
  if (!a) throw new Error('pick an app first: orch computer use "<app>"');
  const exp = grants.get(key(agent, a.app));
  if (!exp || exp < Date.now()) throw new Error(`access to "${a.app}" expired or was revoked; run orch computer use again`);
  return a.app;
}

export async function act(agent: Id, action: "click" | "double" | "type" | "key" | "snapshot", arg: string[]): Promise<string> {
  const app = current(agent);
  return queued(app, async () => {
    await exec(commands.focus(os(), app)).catch(() => {});
    if (action === "snapshot") {
      const file = join(join(await storageRoot(), "computer"), `${Date.now()}.png`);
      await run(os() === "windows" ? "cmd" : "mkdir", os() === "windows" ? ["/c", "mkdir", file.replace(/[\\/][^\\/]+$/, "")] : ["-p", file.replace(/\/[^/]+$/, "")]).catch(() => null);
      await exec(commands.snapshot(os(), file));
      return file;
    }
    if (action === "click" || action === "double") await exec(commands.click(os(), Number(arg[0]), Number(arg[1]), action === "double"));
    else if (action === "type") await exec(commands.type(os(), arg.join(" ")));
    else await exec(commands.key(os(), arg[0] ?? ""));
    return "ok";
  });
}
