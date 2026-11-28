/**
 * Nó Portal: navegador ou dispositivo dentro do canvas. Três motores:
 * - "browser" (padrão): Chrome/Edge do usuário em headless via CDP. A tela chega por screencast;
 *   cliques, rolagem e teclas são repassados. Abre qualquer site (sem bloqueio de iframe), tem
 *   perfil persistente em ~/.orch/portal/profile e o agente controla pelo CLI `orch portal`.
 * - "frame": iframe simples (sem navegador instalado).
 * - "device": emulador/celular Android (adb) ou Simulador iOS.
 * Design Mode: marque uma área da página e mande o recorte com uma pergunta a um agente.
 */
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Bug, Camera, ExternalLink, Maximize, Monitor, PenTool, RotateCw, Smartphone, Tablet, ArrowLeft, Home, Square } from "lucide-react";
import type { CanvasNode, Id, PortalConfig } from "@/core/model";
import { IconButton, openMenu, promptDialog } from "@/design/ui";
import { toast } from "@/design/ui/Toast";
import { useCanvas } from "@/state/canvasStore";
import { updateNodes } from "@/canvas/ops";
import { allowAsset, fileUrl } from "@/notes/noteStore";
import { typeIntoTerminal } from "@/terminals/sessions";
import { pickTerminal } from "@/code/FileTreeBody";
import { getBrowser, inspectorUrl, pageFor, pageSend, screenshot } from "@/portal/browser";
import { type Device, deviceKey, deviceShot, deviceTap, deviceType, listAvds, listDevices, startAvd } from "@/portal/devices";

const SIZES = { full: null, desktop: [1280, 800], tablet: [768, 1024], mobile: [390, 844] } as const;
const WIDTH = { full: "100%", desktop: "1280px", tablet: "768px", mobile: "390px" } as const;

/** "localhost:3000" → "http://localhost:3000"; "busca qualquer" → busca. */
export function normalizeUrl(input: string): string {
  const v = input.trim();
  if (!v) return "";
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(v) || v.startsWith("about:")) return v;
  if (/^(localhost|127\.|\[::1\])/.test(v)) return `http://${v}`;
  if (/^[^\s]+\.[a-z]{2,}(\/|$|:)/i.test(v)) return `https://${v}`;
  return `https://duckduckgo.com/?q=${encodeURIComponent(v)}`;
}

export function setPortal(wsId: Id, id: Id, patch: Partial<PortalConfig>) {
  const c = useCanvas.getState().canvases[wsId];
  if (!c) return;
  useCanvas.getState().commit(wsId, updateNodes(c.doc, [id], (n) => ({ ...n, portal: { url: "", ...n.portal, ...patch } })));
}

const openExternal = (url: string) => void import("@tauri-apps/plugin-opener").then((m) => m.openUrl(url)).catch(() => window.open(url, "_blank", "noopener"));

export function PortalBody({ node, wsId }: { node: CanvasNode; wsId: Id }) {
  const { t } = useTranslation();
  const cfg: PortalConfig = { url: "", viewport: "full", engine: "browser", ...node.portal };
  const [draft, setDraft] = useState(cfg.url);
  const [reload, setReload] = useState(0);
  const [design, setDesign] = useState(false);
  const go = () => setPortal(wsId, node.id, { url: normalizeUrl(draft) });
  // URL mudou por fora (agente, outro portal): atualiza o rascunho durante o render.
  const [seenUrl, setSeenUrl] = useState(cfg.url);
  if (seenUrl !== cfg.url) {
    setSeenUrl(cfg.url);
    setDraft(cfg.url);
  }

  const engineMenu = (x: number, y: number) =>
    void listDevices().then(async (devs) => {
      const avds = await listAvds();
      openMenu({
        x,
        y,
        items: [
          { label: t("portal.engine.browser"), checked: cfg.engine === "browser", onSelect: () => setPortal(wsId, node.id, { engine: "browser" }) },
          { label: t("portal.engine.frame"), checked: cfg.engine === "frame", onSelect: () => setPortal(wsId, node.id, { engine: "frame" }) },
          { type: "separator" },
          { type: "label", label: t("portal.devices") },
          ...devs.map((d) => ({ label: `${d.name} (${d.kind})`, checked: cfg.device?.id === d.id, onSelect: () => setPortal(wsId, node.id, { engine: "device", device: d }) })),
          ...avds.map((a) => ({ label: t("portal.startAvd", { name: a }), onSelect: () => void startAvd(a).then(() => toast(t("portal.avdStarting"))) })),
          ...(devs.length || avds.length ? [] : [{ label: t("portal.noDevices"), disabled: true, onSelect: () => {} }]),
        ],
      });
    });

  const views = [
    { id: "full", icon: Maximize },
    { id: "desktop", icon: Monitor },
    { id: "tablet", icon: Tablet },
    { id: "mobile", icon: Smartphone },
  ] as const;
  const browserMode = cfg.engine === "browser";

  return (
    <div className="flex-1 min-h-0 flex flex-col" onPointerDown={(e) => e.stopPropagation()} onWheel={(e) => e.stopPropagation()}>
      <form
        className="flex items-center gap-0.5 px-1.5 h-9 border-b border-line shrink-0"
        onSubmit={(e) => {
          e.preventDefault();
          go();
        }}
      >
        <IconButton size="sm" label={t("portal.engineMenu")} onClick={(e) => engineMenu(e.clientX, e.clientY)}>
          {cfg.engine === "device" ? <Smartphone size={13} /> : <Monitor size={13} />}
        </IconButton>
        <IconButton size="sm" label={t("portal.reload")} onClick={() => (browserMode ? void pageSend(node.id, "Page.reload") : setReload((n) => n + 1))}>
          <RotateCw size={13} />
        </IconButton>
        <input value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => e.stopPropagation()} placeholder={t("portal.placeholder")} aria-label={t("portal.address")} className="flex-1 min-w-0 h-7 px-2 rounded-md bg-bg border border-line text-xs outline-none focus:border-signal" />
        {cfg.engine !== "device" &&
          views.map((v) => (
            <IconButton key={v.id} size="sm" label={t(`portal.view.${v.id}`)} active={cfg.viewport === v.id} onClick={() => setPortal(wsId, node.id, { viewport: v.id })}>
              <v.icon size={13} />
            </IconButton>
          ))}
        {browserMode && (
          <>
            <IconButton size="sm" label={t("portal.design")} active={design} onClick={() => setDesign((d) => !d)}>
              <PenTool size={13} />
            </IconButton>
            <IconButton size="sm" label={t("portal.screenshot")} onClick={() => void screenshot(node.id).then((p) => (navigator.clipboard.writeText(p), toast(t("portal.shotSaved", { path: p }))), (e) => toast(String(e.message ?? e)))}>
              <Camera size={13} />
            </IconButton>
            <IconButton size="sm" label={t("portal.inspect")} onClick={() => void inspectorUrl(node.id).then(openExternal, (e) => toast(String(e.message ?? e)))}>
              <Bug size={13} />
            </IconButton>
          </>
        )}
        <IconButton size="sm" label={t("portal.external")} disabled={!cfg.url} onClick={() => openExternal(cfg.url)}>
          <ExternalLink size={13} />
        </IconButton>
      </form>
      <div className="flex-1 min-h-0 overflow-auto bg-bg grid justify-center">
        {cfg.engine === "device" && cfg.device ? (
          <DeviceView device={cfg.device} />
        ) : !cfg.url ? (
          <p className="self-center text-sm text-fg-3 p-4 text-center max-w-72">{t("portal.empty")}</p>
        ) : browserMode ? (
          <BrowserView node={node} cfg={cfg} design={design} onDesignDone={() => setDesign(false)} wsId={wsId} />
        ) : (
          <iframe
            key={`${cfg.url}#${reload}`}
            src={cfg.url}
            title={node.title}
            sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-modals allow-downloads"
            referrerPolicy="no-referrer"
            style={{ width: WIDTH[cfg.viewport ?? "full"], maxWidth: cfg.viewport === "full" ? "100%" : undefined }}
            className="h-full bg-white border-x border-line"
          />
        )}
      </div>
    </div>
  );
}

function BrowserView({ node, cfg, design, onDesignDone, wsId }: { node: CanvasNode; cfg: PortalConfig; design: boolean; onDesignDone: () => void; wsId: Id }) {
  const { t } = useTranslation();
  const img = useRef<HTMLImageElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const meta = useRef({ w: 1, h: 1 });
  const [error, setError] = useState<string | null>(null);
  const [rect, setRect] = useState<{ x0: number; y0: number; x1: number; y1: number } | null>(null);

  // Abre a aba, aplica tamanho/UA e começa o screencast.
  useEffect(() => {
    let alive = true;
    let off: (() => void) | undefined;
    void (async () => {
      try {
        const c = await getBrowser();
        const page = await pageFor(node.id, cfg.url);
        const size = SIZES[cfg.viewport ?? "full"];
        const el = box.current;
        const [w, h] = size ?? [Math.max(320, Math.round(el?.clientWidth ?? 800)), Math.max(240, Math.round(el?.clientHeight ?? 600))];
        await c.send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: cfg.viewport === "mobile" }, page.session);
        if (cfg.userAgent) await c.send("Network.setUserAgentOverride", { userAgent: cfg.userAgent }, page.session);
        const cur = (await c.send<{ result: { value: string } }>("Runtime.evaluate", { expression: "location.href", returnByValue: true }, page.session)).result.value;
        if (cur !== cfg.url) await c.send("Page.navigate", { url: cfg.url }, page.session);
        off = c.on("Page.screencastFrame", (p, sid) => {
          if (sid !== page.session) return;
          const m = p.metadata as { deviceWidth: number; deviceHeight: number };
          meta.current = { w: m.deviceWidth, h: m.deviceHeight };
          if (img.current) img.current.src = `data:image/jpeg;base64,${String(p.data)}`;
          void c.send("Page.screencastFrameAck", { sessionId: p.sessionId }, page.session);
        });
        await c.send("Page.startScreencast", { format: "jpeg", quality: 70, maxWidth: w, maxHeight: h, everyNthFrame: 1 }, page.session);
        if (alive) setError(null);
      } catch (e) {
        if (alive) setError(String((e as Error).message ?? e));
      }
    })();
    return () => {
      alive = false;
      off?.();
      void pageSend(node.id, "Page.stopScreencast").catch(() => {});
    };
  }, [node.id, cfg.url, cfg.viewport, cfg.userAgent]);

  const toPage = (e: { clientX: number; clientY: number }) => {
    const r = img.current!.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * meta.current.w, y: ((e.clientY - r.top) / r.height) * meta.current.h };
  };
  const mouse = (type: string, e: React.MouseEvent) => {
    const { x, y } = toPage(e);
    void pageSend(node.id, "Input.dispatchMouseEvent", { type, x, y, button: type === "mouseMoved" ? "none" : "left", clickCount: 1 });
  };

  const finishDesign = async (r: NonNullable<typeof rect>) => {
    const a = toPage({ clientX: Math.min(r.x0, r.x1), clientY: Math.min(r.y0, r.y1) });
    const b = toPage({ clientX: Math.max(r.x0, r.x1), clientY: Math.max(r.y0, r.y1) });
    setRect(null);
    onDesignDone();
    if (b.x - a.x < 4 || b.y - a.y < 4) return;
    const path = await screenshot(node.id, { x: a.x, y: a.y, width: b.x - a.x, height: b.y - a.y });
    const q = await promptDialog(t("portal.designAsk"));
    if (q == null) return;
    const r0 = img.current!.getBoundingClientRect();
    pickTerminal(wsId, r0.left + 40, r0.top + 40, (tid) => typeIntoTerminal(tid, `${q}\n\n(Area of ${cfg.url} at x=${Math.round(a.x)}, y=${Math.round(a.y)}, ${Math.round(b.x - a.x)}×${Math.round(b.y - a.y)} px. Screenshot: ${path})`));
  };

  if (error)
    return (
      <div className="self-center p-4 text-center text-sm text-fg-3 max-w-80">
        <p>{t("portal.browserError")}</p>
        <p className="mt-1 text-2xs font-mono">{error}</p>
      </div>
    );
  return (
    <div ref={box} className="relative w-full h-full grid place-items-start justify-center">
      <img
        ref={img}
        alt={node.title}
        tabIndex={0}
        draggable={false}
        className={design ? "cursor-crosshair max-w-full select-none" : "max-w-full select-none focus:outline-2 focus:outline-signal"}
        onMouseDown={(e) => (design ? setRect({ x0: e.clientX, y0: e.clientY, x1: e.clientX, y1: e.clientY }) : (img.current?.focus(), mouse("mousePressed", e)))}
        onMouseUp={(e) => (design ? rect && void finishDesign({ ...rect, x1: e.clientX, y1: e.clientY }) : mouse("mouseReleased", e))}
        onMouseMove={(e) => (design ? rect && setRect({ ...rect, x1: e.clientX, y1: e.clientY }) : e.buttons === 0 && mouse("mouseMoved", e))}
        onWheel={(e) => {
          const { x, y } = toPage(e);
          void pageSend(node.id, "Input.dispatchMouseEvent", { type: "mouseWheel", x, y, deltaX: e.deltaX, deltaY: e.deltaY });
        }}
        onKeyDown={(e) => {
          e.stopPropagation();
          e.preventDefault();
          if (e.key.length === 1 && !e.ctrlKey && !e.metaKey) void pageSend(node.id, "Input.insertText", { text: e.key });
          else void pageSend(node.id, "Input.dispatchKeyEvent", { type: "keyDown", key: e.key, code: e.code, windowsVirtualKeyCode: e.keyCode, modifiers: (e.altKey ? 1 : 0) | (e.ctrlKey ? 2 : 0) | (e.metaKey ? 4 : 0) | (e.shiftKey ? 8 : 0), ...(e.key === "Enter" ? { text: "\r" } : {}) });
        }}
        onKeyUp={(e) => {
          e.stopPropagation();
          if (e.key.length > 1) void pageSend(node.id, "Input.dispatchKeyEvent", { type: "keyUp", key: e.key, code: e.code, windowsVirtualKeyCode: e.keyCode });
        }}
      />
      {rect && (
        <div
          className="fixed border-2 border-signal bg-signal/10 pointer-events-none"
          style={{ left: Math.min(rect.x0, rect.x1), top: Math.min(rect.y0, rect.y1), width: Math.abs(rect.x1 - rect.x0), height: Math.abs(rect.y1 - rect.y0) }}
        />
      )}
    </div>
  );
}

function DeviceView({ device }: { device: Device }) {
  const { t } = useTranslation();
  const [src, setSrc] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [text, setText] = useState("");
  const img = useRef<HTMLImageElement>(null);

  // Atualiza a tela em ciclo (~1 s): adb não tem stream de vídeo sem ferramentas extras.
  useEffect(() => {
    let alive = true;
    let h = 0;
    const tick = async () => {
      try {
        const p = await deviceShot(device);
        await allowAsset(p);
        if (alive) {
          setSrc(`${fileUrl(p)}?t=${Date.now()}`);
          setError(null);
        }
      } catch (e) {
        if (alive) setError(String((e as Error).message ?? e));
      }
      if (alive) h = window.setTimeout(() => void tick(), 1000);
    };
    void tick();
    return () => {
      alive = false;
      window.clearTimeout(h);
    };
  }, [device]);

  const act = (f: () => Promise<unknown>) => void f().catch((e) => toast(String((e as Error).message ?? e)));
  return (
    <div className="flex flex-col items-center gap-2 p-2 h-full">
      {error && <p className="text-2xs text-fg-3 font-mono max-w-80 text-center">{error}</p>}
      {src && (
        <img
          ref={img}
          src={src}
          alt={device.name}
          draggable={false}
          className="flex-1 min-h-0 object-contain cursor-pointer"
          onClick={(e) => {
            const r = img.current!.getBoundingClientRect();
            const nw = img.current!.naturalWidth;
            const nh = img.current!.naturalHeight;
            const scale = Math.min(r.width / nw, r.height / nh);
            const ox = (r.width - nw * scale) / 2;
            const oy = (r.height - nh * scale) / 2;
            act(() => deviceTap(device, (e.clientX - r.left - ox) / scale, (e.clientY - r.top - oy) / scale));
          }}
        />
      )}
      {device.kind === "android" && (
        <div className="flex items-center gap-1 w-full max-w-96">
          <IconButton size="sm" label={t("portal.back")} onClick={() => act(() => deviceKey(device, "back"))}>
            <ArrowLeft size={13} />
          </IconButton>
          <IconButton size="sm" label={t("portal.home")} onClick={() => act(() => deviceKey(device, "home"))}>
            <Home size={13} />
          </IconButton>
          <IconButton size="sm" label={t("portal.recents")} onClick={() => act(() => deviceKey(device, "recents"))}>
            <Square size={13} />
          </IconButton>
          <form
            className="flex-1"
            onSubmit={(e) => {
              e.preventDefault();
              if (text) act(() => deviceType(device, text).then(() => setText("")));
            }}
          >
            <input value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.stopPropagation()} placeholder={t("portal.typeOnDevice")} aria-label={t("portal.typeOnDevice")} className="w-full h-7 px-2 rounded-md bg-bg border border-line text-xs outline-none focus:border-signal" />
          </form>
        </div>
      )}
    </div>
  );
}
