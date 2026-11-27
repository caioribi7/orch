/**
 * SVG de um desenho dentro de uma caixa w×h (coordenadas locais).
 * Usado pelo nó e pela prévia enquanto você desenha.
 */
import type { DrawConfig } from "@/core/model";
import { CLOSED, arrowHead, denormalizePen, shapePath, strokeOutline } from "./geometry";

/** Folga em volta do traço, para pontas e cantos não serem cortados. */
export const drawPad = (cfg: Pick<DrawConfig, "width" | "shape">) =>
  cfg.shape === "arrow" ? Math.max(10, cfg.width * 4) + 2 : cfg.width / 2 + 4;

export function fillOf(cfg: DrawConfig): string {
  if (!CLOSED.includes(cfg.shape) || !cfg.fill || cfg.fill === "none") return "none";
  return cfg.fill === "solid" ? cfg.stroke : `color-mix(in srgb, ${cfg.stroke} 22%, transparent)`;
}

export function DrawShape({
  cfg,
  w,
  h,
  hit,
  onPointerDown,
  onContextMenu,
}: {
  cfg: DrawConfig;
  w: number;
  h: number;
  /** Camada invisível mais grossa para facilitar o clique no traço. */
  hit?: boolean;
  onPointerDown?: (e: React.PointerEvent) => void;
  onContextMenu?: (e: React.MouseEvent) => void;
}) {
  const pad = drawPad(cfg);
  const events = { onPointerDown, onContextMenu, style: { pointerEvents: hit ? ("visiblePainted" as const) : ("none" as const), cursor: hit ? "move" : undefined } };
  const hitW = Math.max(12, cfg.width + 10);
  let body: React.ReactNode;

  if (cfg.shape === "pen") {
    const pts = denormalizePen(cfg.points ?? [], w, h, pad);
    const d = strokeOutline(pts, cfg.width);
    body = (
      <>
        {hit && <path d={d} fill="transparent" stroke="transparent" strokeWidth={hitW} strokeLinejoin="round" {...events} />}
        <path d={d} style={{ pointerEvents: "none", fill: cfg.stroke }} />
      </>
    );
  } else if (cfg.shape === "line" || cfg.shape === "arrow") {
    const [ax = 0, ay = 0.5, bx = 1, by = 0.5] = cfg.points ?? [];
    const iw = Math.max(0, w - pad * 2);
    const ih = Math.max(0, h - pad * 2);
    const x1 = pad + ax * iw;
    const y1 = pad + ay * ih;
    const x2 = pad + bx * iw;
    const y2 = pad + by * ih;
    body = (
      <>
        {hit && <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="transparent" strokeWidth={hitW} strokeLinecap="round" {...events} />}
        <line x1={x1} y1={y1} x2={x2} y2={y2} strokeWidth={cfg.width} strokeLinecap="round" style={{ pointerEvents: "none", stroke: cfg.stroke }} />
        {cfg.shape === "arrow" && <path d={arrowHead(x1, y1, x2, y2, cfg.width)} strokeWidth={cfg.width / 2} strokeLinejoin="round" style={{ pointerEvents: "none", fill: cfg.stroke, stroke: cfg.stroke }} />}
        {cfg.shape === "arrow" && cfg.twoWay && (
          <path d={arrowHead(x2, y2, x1, y1, cfg.width)} strokeWidth={cfg.width / 2} strokeLinejoin="round" style={{ pointerEvents: "none", fill: cfg.stroke, stroke: cfg.stroke }} />
        )}
      </>
    );
  } else {
    const d = shapePath(cfg.shape, w, h, pad, cfg.radius ?? 0);
    const fill = fillOf(cfg);
    body = (
      <>
        {hit && <path d={d} fill={fill === "none" ? "none" : "transparent"} stroke="transparent" strokeWidth={hitW} {...events} />}
        <path d={d} strokeWidth={cfg.width} strokeLinejoin="round" style={{ pointerEvents: "none", fill, stroke: cfg.stroke }} />
      </>
    );
  }

  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="absolute inset-0 overflow-visible" style={{ pointerEvents: "none" }} aria-hidden>
      {body}
    </svg>
  );
}
