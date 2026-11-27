/** Minimapa: visão geral do canvas; clicar/arrastar move a câmera. */
import { memo, useRef } from "react";
import { useTranslation } from "react-i18next";
import type { Id } from "@/core/model";
import { useApp } from "@/state/appStore";
import { useCanvas } from "@/state/canvasStore";
import { boundsOf, screenToWorld } from "./camera";
import { KIND_META } from "./kinds";

const W = 200;
const H = 128;

export const Minimap = memo(function Minimap({ wsId, viewport }: { wsId: Id; viewport: { w: number; h: number } }) {
  const visible = useApp((s) => s.ui.minimapVisible);
  const doc = useCanvas((s) => s.canvases[wsId]?.doc);
  const camera = useCanvas((s) => s.canvases[wsId]?.camera);
  const dragging = useRef(false);
  const { t } = useTranslation();
  if (!visible || !doc || !camera || viewport.w === 0) return null;

  const nodes = doc.order.map((id) => doc.nodes[id]!).filter(Boolean);
  const view = (() => {
    const a = screenToWorld(camera, { x: 0, y: 0 });
    const b = screenToWorld(camera, { x: viewport.w, y: viewport.h });
    return { x: a.x, y: a.y, w: b.x - a.x, h: b.y - a.y };
  })();
  const world = boundsOf([...nodes, view])!;
  const pad = Math.max(world.w, world.h) * 0.06;
  const bx = world.x - pad;
  const by = world.y - pad;
  const scale = Math.min(W / (world.w + pad * 2), H / (world.h + pad * 2));
  const ox = (W - (world.w + pad * 2) * scale) / 2;
  const oy = (H - (world.h + pad * 2) * scale) / 2;
  const m = (x: number, y: number) => ({ x: (x - bx) * scale + ox, y: (y - by) * scale + oy });

  const centerOn = (e: React.PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const wx = (e.clientX - r.left - ox) / scale + bx;
    const wy = (e.clientY - r.top - oy) / scale + by;
    useCanvas.getState().setCamera(wsId, {
      ...camera,
      x: viewport.w / 2 - wx * camera.zoom,
      y: viewport.h / 2 - wy * camera.zoom,
    });
  };

  const v0 = m(view.x, view.y);
  return (
    <svg
      role="img"
      aria-label={t("canvas.zoom.minimap")}
      width={W}
      height={H}
      className="rounded-md bg-glass border border-line backdrop-blur cursor-pointer"
      onPointerDown={(e) => {
        dragging.current = true;
        e.currentTarget.setPointerCapture(e.pointerId);
        centerOn(e);
      }}
      onPointerMove={(e) => dragging.current && centerOn(e)}
      onPointerUp={() => (dragging.current = false)}
    >
      {nodes.map((n) => {
        const p = m(n.x, n.y);
        return (
          <rect
            key={n.id}
            x={p.x}
            y={p.y}
            width={Math.max(2, n.w * scale)}
            height={Math.max(2, n.h * scale)}
            rx={2}
            fill={n.color ?? KIND_META[n.kind].color}
            opacity={0.55}
          />
        );
      })}
      <rect
        x={v0.x}
        y={v0.y}
        width={view.w * scale}
        height={view.h * scale}
        rx={3}
        fill="var(--orch-signal-soft)"
        stroke="var(--orch-signal)"
        strokeWidth={1.25}
      />
    </svg>
  );
});
