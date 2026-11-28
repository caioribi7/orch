/**
 * Nó Portal: um navegador dentro do canvas (iframe isolado em sandbox).
 * Barra de endereço, recarregar, tamanhos de tela (desktop/tablet/celular) e abrir no navegador.
 * Sites que proíbem ser embutidos (X-Frame-Options) aparecem em branco: use "abrir fora".
 * Agentes ligados controlam o endereço pelo CLI: `orch portal open <portal> <url>`.
 */
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ExternalLink, Monitor, RotateCw, Smartphone, Tablet, Maximize } from "lucide-react";
import type { CanvasNode, Id, PortalConfig } from "@/core/model";
import { IconButton } from "@/design/ui";
import { useCanvas } from "@/state/canvasStore";
import { updateNodes } from "@/canvas/ops";

const WIDTH = { full: "100%", desktop: "1280px", tablet: "768px", mobile: "390px" } as const;

/** "localhost:3000" → "http://localhost:3000"; "busca qualquer" → busca. */
export function normalizeUrl(input: string): string {
  const v = input.trim();
  if (!v) return "";
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(v)) return v;
  if (/^(localhost|127\.|\[::1\])/.test(v)) return `http://${v}`;
  if (/^[^\s]+\.[a-z]{2,}(\/|$|:)/i.test(v)) return `https://${v}`;
  return `https://duckduckgo.com/?q=${encodeURIComponent(v)}`;
}

export function setPortal(wsId: Id, id: Id, patch: Partial<PortalConfig>) {
  const c = useCanvas.getState().canvases[wsId];
  if (!c) return;
  useCanvas.getState().commit(wsId, updateNodes(c.doc, [id], (n) => ({ ...n, portal: { url: "", ...n.portal, ...patch } })));
}

export function PortalBody({ node, wsId }: { node: CanvasNode; wsId: Id }) {
  const { t } = useTranslation();
  const cfg: PortalConfig = { url: "", viewport: "full", ...node.portal };
  const [draft, setDraft] = useState(cfg.url);
  const [reload, setReload] = useState(0);
  const go = () => setPortal(wsId, node.id, { url: normalizeUrl(draft) });
  const views = [
    { id: "full", icon: Maximize },
    { id: "desktop", icon: Monitor },
    { id: "tablet", icon: Tablet },
    { id: "mobile", icon: Smartphone },
  ] as const;

  return (
    <div className="flex-1 min-h-0 flex flex-col" onPointerDown={(e) => e.stopPropagation()} onWheel={(e) => e.stopPropagation()}>
      <form
        className="flex items-center gap-0.5 px-1.5 h-9 border-b border-line shrink-0"
        onSubmit={(e) => {
          e.preventDefault();
          go();
        }}
      >
        <IconButton size="sm" label={t("portal.reload")} onClick={() => setReload((n) => n + 1)}>
          <RotateCw size={13} />
        </IconButton>
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => e.stopPropagation()}
          placeholder={t("portal.placeholder")}
          aria-label={t("portal.address")}
          className="flex-1 min-w-0 h-7 px-2 rounded-md bg-bg border border-line text-xs outline-none focus:border-signal"
        />
        {views.map((v) => (
          <IconButton key={v.id} size="sm" label={t(`portal.view.${v.id}`)} active={cfg.viewport === v.id} onClick={() => setPortal(wsId, node.id, { viewport: v.id })}>
            <v.icon size={13} />
          </IconButton>
        ))}
        <IconButton size="sm" label={t("portal.external")} disabled={!cfg.url} onClick={() => void import("@tauri-apps/plugin-opener").then((m) => m.openUrl(cfg.url)).catch(() => window.open(cfg.url, "_blank", "noopener"))}>
          <ExternalLink size={13} />
        </IconButton>
      </form>
      <div className="flex-1 min-h-0 overflow-auto bg-bg grid justify-center">
        {cfg.url ? (
          <iframe
            key={`${cfg.url}#${reload}`}
            src={cfg.url}
            title={node.title}
            sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-modals allow-downloads"
            referrerPolicy="no-referrer"
            style={{ width: WIDTH[cfg.viewport ?? "full"], maxWidth: cfg.viewport === "full" ? "100%" : undefined }}
            className="h-full bg-white border-x border-line"
          />
        ) : (
          <p className="self-center text-sm text-fg-3 p-4 text-center max-w-72">{t("portal.empty")}</p>
        )}
      </div>
    </div>
  );
}
