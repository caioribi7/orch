/**
 * Nó de desenho: só o SVG, sem cartão. O clique pega no traço (ou no preenchimento); o vazio
 * dentro da caixa "atravessa" para o canvas. Selecionado mostra a caixa tracejada e as alças.
 */
import { useTranslation } from "react-i18next";
import type { CanvasNode } from "@/core/model";
import { cx } from "@/design/ui";
import type { NodeGestures } from "../NodeView";
import { HANDLES } from "../handles";
import { DrawShape } from "./DrawShape";

export function DrawingView({ node, selected, g }: { node: CanvasNode; selected: boolean; g: NodeGestures }) {
  const { t } = useTranslation();
  if (!node.draw) return null;
  return (
    <div
      data-node={node.id}
      data-drawing
      role="img"
      aria-label={`${t("canvas.kinds.drawing")}: ${t(`draw.shapes.${node.draw.shape}`)}`}
      aria-selected={selected}
      tabIndex={0}
      onContextMenu={(e) => g.openNodeMenu(e, node.id)}
      style={{ transform: `translate(${node.x}px, ${node.y}px)`, width: node.w, height: node.h }}
      className="absolute left-0 top-0 pointer-events-none focus-visible:outline-offset-2"
    >
      <DrawShape
        cfg={node.draw}
        w={node.w}
        h={node.h}
        hit
        onPointerDown={(e) => {
          if (e.button === 0) g.startMove(e, node.id);
        }}
        onContextMenu={(e) => g.openNodeMenu(e, node.id)}
      />
      {selected && (
        <>
          <div className="absolute -inset-[3px] rounded-[4px] border-[1.5px] border-dashed border-signal pointer-events-auto cursor-move" onPointerDown={(e) => e.button === 0 && g.startMove(e, node.id)} onContextMenu={(e) => g.openNodeMenu(e, node.id)} />
          {!node.locked &&
            HANDLES.map(({ h, cls, cursor }) => (
              <div
                key={h}
                onPointerDown={(e) => e.button === 0 && g.startResize(e, node.id, h)}
                style={{ cursor }}
                className={cx("absolute z-10 pointer-events-auto", cls, h.length === 2 && "rounded-[3px] bg-surface border-[1.5px] border-signal")}
              />
            ))}
        </>
      )}
    </div>
  );
}
