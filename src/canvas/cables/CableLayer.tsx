/**
 * Camada dos cabos (SVG dentro do mundo, atrás dos nós).
 *
 * A física da corda roda FORA do React: um laço de requestAnimationFrame atualiza o atributo `d`
 * de cada <path> direto no DOM e para sozinho quando todas as cordas assentam (custo zero parado).
 * O React só re-renderiza quando o documento muda (cabo novo, nó movido…), e isso reacorda o laço.
 */
import { useLayoutEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import type { CanvasDoc, Edge, Id } from "@/core/model";
import { toast } from "@/design/ui/Toast";
import { useApp } from "@/state/appStore";
import { useCanvas } from "@/state/canvasStore";
import type { Rect } from "../camera";
import { nodeRect } from "../ops";
import { disconnect, moveTie, removeTie } from "./edges";
import { cablePolylines, useCablePulse } from "./cableStore";
import {
  type Pt,
  type Rope,
  anchorOn,
  center,
  circuitPoints,
  makeRope,
  ropePoints,
  roundedPath,
  segmentsFor,
  smoothPath,
  stepRope,
} from "./physics";

interface Geo {
  a: Pt;
  b: Pt;
  pin?: Pt;
}

function geometry(doc: CanvasDoc, e: Edge, tieOf: Map<Id, Pt>): Geo | null {
  const na = doc.nodes[e.a];
  const nb = doc.nodes[e.b];
  if (!na || !nb) return null;
  const ra = nodeRect(na);
  const rb = nodeRect(nb);
  const pin = tieOf.get(e.id);
  return { a: anchorOn(ra, pin ?? center(rb)), b: anchorOn(rb, pin ?? center(ra)), pin };
}

function tieMap(doc: CanvasDoc): Map<Id, Pt> {
  const m = new Map<Id, Pt>();
  for (const t of Object.values(doc.ties ?? {})) for (const e of t.edges) m.set(e, { x: t.x, y: t.y });
  return m;
}

/** Nós que as cordas contornam (grupos e desenhos não: são molduras/rabiscos). */
function obstaclesOf(doc: CanvasDoc): Rect[] {
  return doc.order.flatMap((id) => {
    const n = doc.nodes[id];
    return n && n.kind !== "group" && n.kind !== "drawing" ? [nodeRect(n)] : [];
  });
}

export function CableLayer({ wsId }: { wsId: Id }) {
  const { t } = useTranslation();
  const doc = useCanvas((s) => s.canvases[wsId]?.doc);
  const style = useApp((s) => s.ui.cableStyle ?? "rope");
  const pulse = useCablePulse((s) => s.until);
  // Área de clique de ~12 px na tela, qualquer que seja o zoom.
  const hitWidth = useCanvas((s) => Math.max(12, 12 / (s.canvases[wsId]?.camera.zoom ?? 1)));
  const ropes = useRef(new Map<Id, Rope>());
  const paths = useRef(new Map<Id, { vis: SVGPathElement | null; hit: SVGPathElement | null }>());
  const raf = useRef(0);
  const docRef = useRef(doc);

  const edges = Object.values(doc?.edges ?? {});

  // Corda: (re)cria as partículas e acorda o laço sempre que o documento muda. Layout effect:
  // o primeiro passo roda antes da pintura, então a corda nunca aparece "reta" por um quadro.
  useLayoutEffect(() => {
    docRef.current = doc;
    if (!doc) return;
    if (style !== "rope") {
      for (const e of Object.values(doc.edges ?? {})) {
        const na = doc.nodes[e.a];
        const nb = doc.nodes[e.b];
        if (na && nb) cablePolylines.set(e.id, circuitPoints(nodeRect(na), nodeRect(nb)));
      }
      return;
    }
    const live = new Set(edges.map((e) => e.id));
    for (const id of [...ropes.current.keys()]) if (!live.has(id)) ropes.current.delete(id);
    const ties = tieMap(doc);
    for (const e of edges) {
      const g = geometry(doc, e, ties);
      if (!g) continue;
      const r = ropes.current.get(e.id);
      if (!r || r.n !== segmentsFor(g.a, g.b)) {
        // Mantém a corda velha se o tamanho mudou pouco (evita "saltos" ao arrastar nós).
        if (!r || Math.abs(r.n - segmentsFor(g.a, g.b)) > 3) ropes.current.set(e.id, makeRope(g.a, g.b));
      }
    }
    let calm = 0;
    const tick = () => {
      const d = docRef.current;
      if (!d) return;
      const ties2 = tieMap(d);
      const obstacles = obstaclesOf(d);
      let moved = 0;
      for (const e of Object.values(d.edges ?? {})) {
        const g = geometry(d, e, ties2);
        const r = ropes.current.get(e.id);
        if (!g || !r) continue;
        moved = Math.max(moved, stepRope(r, g.a, g.b, obstacles, g.pin));
        const pts = ropePoints(r);
        cablePolylines.set(e.id, pts);
        const p = paths.current.get(e.id);
        const dAttr = smoothPath(pts);
        p?.vis?.setAttribute("d", dAttr);
        p?.hit?.setAttribute("d", dAttr);
      }
      calm = moved < 0.05 ? calm + 1 : 0;
      raf.current = calm > 30 ? 0 : requestAnimationFrame(tick);
    };
    cancelAnimationFrame(raf.current);
    tick();
    return () => cancelAnimationFrame(raf.current);
  }, [doc, style]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!doc || (!edges.length && !doc.ties)) return null;
  // Circuito: caminho calculado aqui. Corda: o `d` é escrito pelo laço da física (sem prop).
  const circuitD = (e: Edge): string | undefined => {
    if (style !== "circuit") return undefined;
    const na = doc.nodes[e.a];
    const nb = doc.nodes[e.b];
    return na && nb ? roundedPath(circuitPoints(nodeRect(na), nodeRect(nb))) : "";
  };

  const canCut = () => {
    const tool = useCanvas.getState().tool;
    return tool === "select" || tool === "connect";
  };

  const cut = (id: Id) => {
    const c = useCanvas.getState().canvases[wsId];
    if (!c) return;
    useCanvas.getState().commit(wsId, disconnect(c.doc, [id]));
    toast(t("cables.cut"), { label: t("common.undo"), run: () => useCanvas.getState().undo(wsId) });
  };

  const names = (e: Edge) => `${doc.nodes[e.a]?.title ?? ""} ↔ ${doc.nodes[e.b]?.title ?? ""}`;

  return (
    <svg className="pointer-events-none absolute left-0 top-0 overflow-visible" width={1} height={1} aria-hidden="true" data-cables>
      {edges.map((e) => {
        const d = circuitD(e);
        const flowing = pulse[e.id] !== undefined;
        return (
          <g key={e.id} className="orch-cable">
            <path
              ref={(el) => {
                const p = paths.current.get(e.id) ?? { vis: null, hit: null };
                p.vis = el;
                paths.current.set(e.id, p);
              }}
              d={d}
              fill="none"
              strokeWidth={flowing ? 3.5 : 2.5}
              strokeLinecap="round"
              className={`orch-cable-vis${flowing ? " orch-cable-flow" : ""}`}
            />
            <path
              ref={(el) => {
                const p = paths.current.get(e.id) ?? { vis: null, hit: null };
                p.hit = el;
                paths.current.set(e.id, p);
              }}
              d={d}
              fill="none"
              stroke="transparent"
              strokeWidth={hitWidth}
              style={{ pointerEvents: "stroke", cursor: "pointer" }}
              data-edge={e.id}
              onPointerDown={(ev) => {
                if (ev.button === 0 && canCut() && !ev.altKey) ev.stopPropagation();
              }}
              onClick={(ev) => {
                if (ev.button === 0 && canCut() && !ev.altKey) cut(e.id);
              }}
            >
              <title>{t("cables.cutHint", { names: names(e) })}</title>
            </path>
          </g>
        );
      })}
      {style === "rope" &&
        Object.values(doc.ties ?? {}).map((tie) => <TieHandle key={tie.id} wsId={wsId} id={tie.id} x={tie.x} y={tie.y} />)}
    </svg>
  );
}

function TieHandle({ wsId, id, x, y }: { wsId: Id; id: Id; x: number; y: number }) {
  const { t } = useTranslation();
  const drag = useRef<{ sx: number; sy: number; x: number; y: number; before: CanvasDoc } | null>(null);
  return (
    <rect
      x={x - 8}
      y={y - 6}
      width={16}
      height={12}
      rx={4}
      fill="var(--orch-surface-3)"
      stroke="var(--orch-signal)"
      strokeWidth={1.5}
      style={{ pointerEvents: "all", cursor: "move" }}
      data-tie={id}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.stopPropagation();
        const c = useCanvas.getState().canvases[wsId];
        if (!c) return;
        (e.target as Element).setPointerCapture(e.pointerId);
        drag.current = { sx: e.clientX, sy: e.clientY, x, y, before: c.doc };
      }}
      onPointerMove={(e) => {
        const g = drag.current;
        const c = useCanvas.getState().canvases[wsId];
        if (!g || !c) return;
        const z = c.camera.zoom;
        useCanvas.getState().setDoc(wsId, moveTie(c.doc, id, g.x + (e.clientX - g.sx) / z, g.y + (e.clientY - g.sy) / z));
      }}
      onPointerUp={() => {
        const g = drag.current;
        drag.current = null;
        const c = useCanvas.getState().canvases[wsId];
        if (g && c && c.doc !== g.before) useCanvas.getState().commit(wsId, c.doc, g.before);
      }}
      onDoubleClick={(e) => {
        e.stopPropagation();
        const c = useCanvas.getState().canvases[wsId];
        if (c) useCanvas.getState().commit(wsId, removeTie(c.doc, id));
      }}
    >
      <title>{t("cables.tieHint")}</title>
    </rect>
  );
}
