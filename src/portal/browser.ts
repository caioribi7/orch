/**
 * Navegador real dos portais: Chrome/Edge/Chromium do usuário em modo headless, controlado pelo
 * Chrome DevTools Protocol (CDP). Sem janela extra, sem X-Frame-Options, e o agente pode clicar,
 * digitar, ler o DOM, o console e tirar screenshots.
 *
 * Um único navegador por sessão do app (perfil em ~/.orch/portal/profile = sessões compartilhadas
 * entre portais). Cada portal é um "target" (aba) com a própria sessão CDP.
 */
import { invoke } from "@tauri-apps/api/core";
import type { Id } from "@/core/model";
import { isTauri, storageRoot } from "@/core/storage";
import { fileOp, join, readFile, run } from "@/code/git";

type Handler = (params: Record<string, unknown>, sessionId?: string) => void;

export class Cdp {
  private ws: WebSocket;
  private seq = 0;
  private pending = new Map<number, { ok: (v: unknown) => void; err: (e: Error) => void }>();
  private handlers = new Map<string, Set<Handler>>();
  readonly ready: Promise<void>;

  constructor(url: string) {
    this.ws = new WebSocket(url);
    this.ready = new Promise((ok, err) => {
      this.ws.onopen = () => ok();
      this.ws.onerror = () => err(new Error("CDP connection failed"));
    });
    this.ws.onmessage = (ev) => {
      const m = JSON.parse(String(ev.data)) as { id?: number; result?: unknown; error?: { message: string }; method?: string; params?: Record<string, unknown>; sessionId?: string };
      if (m.id != null) {
        const p = this.pending.get(m.id);
        this.pending.delete(m.id);
        if (m.error) p?.err(new Error(m.error.message));
        else p?.ok(m.result);
      } else if (m.method) for (const h of this.handlers.get(m.method) ?? []) h(m.params ?? {}, m.sessionId);
    };
  }

  send<T = Record<string, unknown>>(method: string, params: Record<string, unknown> = {}, sessionId?: string): Promise<T> {
    const id = ++this.seq;
    this.ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
    return new Promise((ok, err) => this.pending.set(id, { ok: ok as (v: unknown) => void, err }));
  }

  on(method: string, h: Handler) {
    if (!this.handlers.has(method)) this.handlers.set(method, new Set());
    this.handlers.get(method)!.add(h);
    return () => this.handlers.get(method)?.delete(h);
  }
}

/** Onde procurar o navegador em cada SO (primeiro que existir). */
export function browserCandidates(os: "windows" | "mac" | "linux"): string[] {
  if (os === "windows")
    return [
      "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
      "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
      "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
      "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
    ];
  if (os === "mac")
    return [
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
      "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
      "/Applications/Chromium.app/Contents/MacOS/Chromium",
      "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser",
    ];
  return ["google-chrome", "google-chrome-stable", "chromium", "chromium-browser", "microsoft-edge", "brave-browser"];
}

export const hostOs = (): "windows" | "mac" | "linux" => (/windows/i.test(navigator.userAgent) ? "windows" : /mac/i.test(navigator.userAgent) ? "mac" : "linux");

async function findBrowser(): Promise<string | null> {
  const os = hostOs();
  const list = browserCandidates(os);
  if (os === "linux") {
    for (const b of list) if ((await run("which", [b])).code === 0) return b;
    return null;
  }
  const infos = await invoke<{ kind: string }[]>("fs_stat", { paths: list });
  const i = infos.findIndex((f) => f.kind === "file");
  return i >= 0 ? list[i]! : null;
}

let browser: Promise<Cdp> | null = null;

/** Liga (uma vez) o navegador headless e conecta no CDP. */
export function getBrowser(): Promise<Cdp> {
  if (!isTauri) return Promise.reject(new Error("desktop only"));
  browser ??= (async () => {
    const exe = await findBrowser();
    if (!exe) throw new Error("Chrome, Edge or Chromium not found");
    const profile = join(join(await storageRoot(), "portal"), "profile");
    await fileOp("mkdir", profile).catch(() => {});
    const portFile = join(profile, "DevToolsActivePort");
    await fileOp("remove", portFile).catch(() => {});
    await invoke("proc_spawn", {
      program: exe,
      args: ["--headless=new", "--remote-debugging-port=0", "--remote-allow-origins=*", `--user-data-dir=${profile}`, "--no-first-run", "--no-default-browser-check", "--mute-audio", "about:blank"],
      cwd: null,
    });
    // O navegador escreve a porta e o caminho do WebSocket nesse arquivo.
    for (let i = 0; i < 50; i++) {
      const txt = await readFile(portFile).catch(() => null);
      const [port, path] = (txt ?? "").trim().split(/\r?\n/);
      if (port && path) {
        const c = new Cdp(`ws://127.0.0.1:${port}${path}`);
        await c.ready;
        (c as Cdp & { port: string }).port = port;
        return c;
      }
      await new Promise((r) => setTimeout(r, 200));
    }
    throw new Error("browser did not start");
  })().catch((e) => {
    browser = null;
    throw e;
  });
  return browser;
}

export interface Page {
  targetId: string;
  session: string;
  console: string[];
}
const pages = new Map<Id, Promise<Page>>();

/** Aba do portal `id` (cria na primeira vez). */
export function pageFor(id: Id, url = "about:blank"): Promise<Page> {
  let p = pages.get(id);
  if (!p) {
    p = (async () => {
      const c = await getBrowser();
      const { targetId } = await c.send<{ targetId: string }>("Target.createTarget", { url });
      const { sessionId } = await c.send<{ sessionId: string }>("Target.attachToTarget", { targetId, flatten: true });
      const page: Page = { targetId, session: sessionId, console: [] };
      await Promise.all(["Page.enable", "Runtime.enable", "Network.enable"].map((m) => c.send(m, {}, sessionId)));
      c.on("Runtime.consoleAPICalled", (prm, sid) => {
        if (sid !== sessionId) return;
        const args = (prm.args as { value?: unknown; description?: string }[]).map((a) => (a.value !== undefined ? String(a.value) : a.description ?? "")).join(" ");
        page.console.push(`[${String(prm.type)}] ${args}`);
        if (page.console.length > 200) page.console.shift();
      });
      c.on("Runtime.exceptionThrown", (prm, sid) => sid === sessionId && page.console.push(`[error] ${String((prm.exceptionDetails as { text?: string })?.text ?? "")}`));
      return page;
    })();
    p.catch(() => pages.delete(id));
    pages.set(id, p);
  }
  return p;
}

export async function closePage(id: Id) {
  const p = pages.get(id);
  pages.delete(id);
  if (p) await p.then(async (pg) => (await getBrowser()).send("Target.closeTarget", { targetId: pg.targetId })).catch(() => {});
}

/** Atalho: manda um comando CDP para a aba do portal. */
export async function pageSend<T = Record<string, unknown>>(id: Id, method: string, params: Record<string, unknown> = {}): Promise<T> {
  const [c, p] = await Promise.all([getBrowser(), pageFor(id)]);
  return c.send<T>(method, params, p.session);
}

export async function evaluate(id: Id, expression: string): Promise<unknown> {
  const r = await pageSend<{ result: { value?: unknown; description?: string }; exceptionDetails?: { text: string } }>(id, "Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.text);
  return r.result.value ?? r.result.description;
}

/** Screenshot (PNG) salvo em ~/.orch/portal/shots; devolve o caminho. */
export async function screenshot(id: Id, clip?: { x: number; y: number; width: number; height: number }): Promise<string> {
  const { data } = await pageSend<{ data: string }>(id, "Page.captureScreenshot", { format: "png", ...(clip ? { clip: { ...clip, scale: 1 } } : {}) });
  const rel = `portal/shots/${new Date().toISOString().replace(/[:.]/g, "-")}.png`;
  return invoke<string>("storage_write_bytes", { path: rel, base64: data });
}

/** Clicar num seletor CSS ou em "x,y". */
export async function click(id: Id, target: string) {
  let x: number;
  let y: number;
  const m = /^(\d+)\s*,\s*(\d+)$/.exec(target);
  if (m) [x, y] = [Number(m[1]), Number(m[2])];
  else {
    const r = (await evaluate(id, `(() => { const e = document.querySelector(${JSON.stringify(target)}); if (!e) return null; e.scrollIntoView({block:"center"}); const b = e.getBoundingClientRect(); return [b.x + b.width/2, b.y + b.height/2]; })()`)) as [number, number] | null;
    if (!r) throw new Error(`no element matches ${target}`);
    [x, y] = r;
  }
  for (const type of ["mousePressed", "mouseReleased"]) await pageSend(id, "Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 });
  return { x, y };
}

export async function typeText(id: Id, selector: string | null, text: string) {
  if (selector) await click(id, selector);
  await pageSend(id, "Input.insertText", { text });
}

const KEYS: Record<string, [string, number]> = { Enter: ["Enter", 13], Tab: ["Tab", 9], Escape: ["Escape", 27], Backspace: ["Backspace", 8], ArrowUp: ["ArrowUp", 38], ArrowDown: ["ArrowDown", 40], ArrowLeft: ["ArrowLeft", 37], ArrowRight: ["ArrowRight", 39] };
export async function pressKey(id: Id, key: string) {
  const [k, code] = KEYS[key] ?? [key, key.toUpperCase().charCodeAt(0)];
  for (const type of ["keyDown", "keyUp"]) await pageSend(id, "Input.dispatchKeyEvent", { type, key: k, windowsVirtualKeyCode: code, ...(k === "Enter" && type === "keyDown" ? { text: "\r" } : {}) });
}

/** URL do DevTools (inspetor) da aba, para abrir no navegador do sistema. */
export async function inspectorUrl(id: Id): Promise<string> {
  const c = (await getBrowser()) as Cdp & { port: string };
  const p = await pageFor(id);
  return `http://127.0.0.1:${c.port}/devtools/inspector.html?ws=127.0.0.1:${c.port}/devtools/page/${p.targetId}`;
}
