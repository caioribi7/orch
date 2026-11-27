/**
 * Paleta da ferramenta Desenho: forma, cor, preenchimento, espessura ([ e ]), raio e Smart Draw.
 * Mudar algo aqui também muda os desenhos selecionados.
 */
import { useTranslation } from "react-i18next";
import {
  ArrowBigRight,
  Circle,
  Cloud,
  Diamond,
  Hexagon,
  Minus,
  MoveUpRight,
  PaintBucket,
  Pencil,
  Sparkles,
  Square,
  Star,
  Triangle,
  type LucideIcon,
} from "lucide-react";
import type { DrawConfig, ShapeKind } from "@/core/model";
import { cx } from "@/design/ui";
import { shortcutLabel } from "@/core/shortcuts";
import { DRAW_COLORS, type DrawStyle, useDraw } from "./drawStore";
import { patchSelectedDrawings } from "../controller";

export const SHAPES: { id: ShapeKind; icon: LucideIcon }[] = [
  { id: "pen", icon: Pencil },
  { id: "line", icon: Minus },
  { id: "arrow", icon: MoveUpRight },
  { id: "rect", icon: Square },
  { id: "ellipse", icon: Circle },
  { id: "diamond", icon: Diamond },
  { id: "triangle", icon: Triangle },
  { id: "hexagon", icon: Hexagon },
  { id: "star", icon: Star },
  { id: "cloud", icon: Cloud },
  { id: "blockArrow", icon: ArrowBigRight },
];

const FILLS: NonNullable<DrawConfig["fill"]>[] = ["none", "soft", "solid"];

export function DrawPalette() {
  const { t } = useTranslation();
  const s = useDraw();
  const apply = (p: Partial<Pick<DrawStyle, "stroke" | "width" | "fill" | "radius">>) => {
    s.set(p);
    patchSelectedDrawings(p);
  };
  const btn = "size-8 grid place-items-center rounded-md text-fg-2 hover:text-fg hover:bg-surface-2 aria-pressed:bg-accent-soft aria-pressed:text-accent";
  const sep = <span aria-hidden className="w-px h-6 bg-line mx-1" />;

  return (
    <div
      role="toolbar"
      aria-label={t("draw.palette")}
      onPointerDown={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
      className="absolute top-3 left-1/2 -translate-x-1/2 z-20 w-max max-w-[calc(100%-24px)] flex flex-wrap justify-center items-center gap-0.5 p-1 rounded-lg bg-glass border border-line shadow-md backdrop-blur"
    >
      {SHAPES.map(({ id, icon: Icon }) => (
        <button key={id} type="button" className={btn} aria-pressed={s.shape === id} title={t(`draw.shapes.${id}`)} aria-label={t(`draw.shapes.${id}`)} onClick={() => s.set({ shape: id })}>
          <Icon size={16} />
        </button>
      ))}
      {sep}
      {DRAW_COLORS.map((c) => (
        <button
          key={c}
          type="button"
          aria-pressed={s.stroke === c}
          aria-label={t("draw.color", { color: c })}
          title={c}
          onClick={() => apply({ stroke: c })}
          className={cx("size-6 rounded-full grid place-items-center", s.stroke === c && "ring-2 ring-signal ring-offset-2 ring-offset-bg")}
        >
          <span className="size-4 rounded-full border border-line" style={{ background: c }} />
        </button>
      ))}
      {sep}
      <button
        type="button"
        className={btn}
        aria-label={t("draw.fill.label", { mode: t(`draw.fill.${s.fill}`) })}
        title={t("draw.fill.label", { mode: t(`draw.fill.${s.fill}`) })}
        onClick={() => apply({ fill: FILLS[(FILLS.indexOf(s.fill) + 1) % FILLS.length] })}
      >
        <PaintBucket size={16} style={{ opacity: s.fill === "none" ? 0.45 : 1 }} />
      </button>
      <label className="flex items-center gap-1 px-1 text-2xs text-fg-3" title={`${t("draw.width")} (${shortcutLabel("draw.thinner")} / ${shortcutLabel("draw.thicker")})`}>
        <span className="sr-only">{t("draw.width")}</span>
        <input
          type="range"
          min={1}
          max={16}
          value={s.width}
          onChange={(e) => apply({ width: Number(e.target.value) })}
          className="w-16 accent-[var(--orch-accent)]"
        />
        <span className="w-5 tabular-nums text-fg-2">{s.width}</span>
      </label>
      {s.shape === "rect" && (
        <label className="flex items-center gap-1 px-1 text-2xs text-fg-3" title={t("draw.radius")}>
          <span>{t("draw.radiusShort")}</span>
          <input type="range" min={0} max={48} value={s.radius} onChange={(e) => apply({ radius: Number(e.target.value) })} className="w-14 accent-[var(--orch-accent)]" />
        </label>
      )}
      {s.shape === "pen" && (
        <>
          {sep}
          <button type="button" className={btn} aria-pressed={s.smart} aria-label={t("draw.smart")} title={t("draw.smartHint")} onClick={() => s.set({ smart: !s.smart })}>
            <Sparkles size={16} />
          </button>
        </>
      )}
    </div>
  );
}
