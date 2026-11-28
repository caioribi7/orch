import { describe, expect, it } from "vitest";
import type { CanvasDoc, CanvasNode } from "@/core/model";
import * as org from "../organize";
import * as ops from "../ops";
import * as E from "./edges";

const node = (id: string, kind: CanvasNode["kind"] = "terminal", x = 0): CanvasNode => ({ id, kind, x, y: 0, w: 200, h: 100, title: id });
const docOf = (...ns: CanvasNode[]): CanvasDoc => ({ nodes: Object.fromEntries(ns.map((n) => [n.id, n])), order: ns.map((n) => n.id) });

describe("cabos", () => {
  it("liga sem duplicar e sem laço", () => {
    let d = docOf(node("a"), node("b", "note", 300));
    d = E.connect(d, "a", ["b", "a"]).doc;
    expect(E.edgeList(d)).toHaveLength(1);
    expect(E.connect(d, "b", ["a"]).ids).toHaveLength(0);
    expect(E.neighbors(d, "a")).toEqual(["b"]);
  });

  it("apagar nó apaga o cabo e o tie", () => {
    let d = docOf(node("a"), node("b", "note", 300), node("c", "note", 600));
    d = E.connect(d, "a", ["b", "c"]).doc;
    d = E.tieEdges(d, Object.keys(d.edges!), { x: 10, y: 10 });
    expect(Object.keys(d.ties!)).toHaveLength(1);
    d = org.normalizeDoc(ops.removeNodes(d, ["c"]));
    expect(E.edgeList(d)).toHaveLength(1);
    expect(Object.keys(d.ties!)).toHaveLength(0);
  });

  it("nota que entra num binder passa o cabo para o binder", () => {
    let d = docOf(node("t"), node("n", "note", 300), node("bd", "binder", 600));
    d = E.connect(d, "t", ["n"]).doc;
    d = org.addToBinder(d, "bd", ["n"]);
    const [e] = E.edgeList(d);
    expect([e!.a, e!.b].sort()).toEqual(["bd", "t"]);
  });

  it("copiar e colar leva os cabos internos", () => {
    let d = docOf(node("a"), node("b", "text", 300), node("c", "text", 600));
    d = E.connect(d, "a", ["b", "c"]).doc;
    const p = org.parsePayload(JSON.stringify(org.copyPayload(d, ["a", "b"])))!;
    expect(p.edges).toHaveLength(1);
    const r = org.pasteNodes(d, p.nodes, { x: 0, y: 500 }, p.edges);
    expect(E.edgeList(r.doc)).toHaveLength(3);
    expect(E.neighbors(r.doc, r.ids[0]!)).toHaveLength(1);
  });

  it("normalize devolve o mesmo doc sem mudanças", () => {
    const d = E.connect(docOf(node("a"), node("b", "note", 300)), "a", ["b"]).doc;
    expect(org.normalizeDoc(d)).toBe(d);
  });
});

import * as P from "./physics";

describe("física e geometria dos cabos", () => {
  it("âncora fica na borda, na direção do outro nó", () => {
    const r = { x: 0, y: 0, w: 100, h: 50 };
    expect(P.anchorOn(r, { x: 500, y: 25 })).toEqual({ x: 100, y: 25 });
    expect(P.anchorOn(r, { x: 50, y: -300 })).toEqual({ x: 50, y: 0 });
  });

  it("corda assenta, cai com a gravidade e respeita o comprimento", () => {
    const a = { x: 0, y: 0 };
    const b = { x: 400, y: 0 };
    const rope = P.makeRope(a, b);
    let moved = Infinity;
    for (let i = 0; i < 600 && moved > 0.01; i++) moved = P.stepRope(rope, a, b, []);
    expect(moved).toBeLessThan(0.05);
    const pts = P.ropePoints(rope);
    expect(pts[0]).toEqual(a);
    expect(pts[pts.length - 1]).toEqual(b);
    const mid = pts[pts.length >> 1]!;
    expect(mid.y).toBeGreaterThan(20); // caiu
    let len = 0;
    for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i]!.x - pts[i - 1]!.x, pts[i]!.y - pts[i - 1]!.y);
    expect(len).toBeLessThan(P.restLength(a, b) * 1.02);
  });

  it("corda desvia de um nó no caminho", () => {
    const a = { x: 0, y: 0 };
    const b = { x: 600, y: 0 };
    const box = { x: 250, y: -20, w: 100, h: 200 };
    const rope = P.makeRope(a, b);
    for (let i = 0; i < 400; i++) P.stepRope(rope, a, b, [box]);
    for (const p of P.ropePoints(rope).slice(2, -2)) {
      const inside = p.x > box.x && p.x < box.x + box.w && p.y > box.y && p.y < box.y + box.h;
      expect(inside).toBe(false);
    }
  });

  it("circuito tem no máximo duas curvas", () => {
    const pts = P.circuitPoints({ x: 0, y: 0, w: 100, h: 50 }, { x: 400, y: 300, w: 100, h: 50 });
    expect(pts.length).toBeLessThanOrEqual(4);
    expect(pts[0]).toEqual({ x: 100, y: 25 });
    expect(pts[pts.length - 1]).toEqual({ x: 400, y: 325 });
  });

  it("traço do cable tie acha o cruzamento", () => {
    const hit = P.crossing({ x: 50, y: -10 }, { x: 50, y: 10 }, [{ x: 0, y: 0 }, { x: 100, y: 0 }]);
    expect(hit).toEqual({ x: 50, y: 0 });
    expect(P.crossing({ x: 50, y: 5 }, { x: 50, y: 10 }, [{ x: 0, y: 0 }, { x: 100, y: 0 }])).toBeNull();
  });
});

describe("cable tie", () => {
  it("prende a corda no ponto do tie, sem laço no trecho curto", () => {
    const a = { x: 0, y: 0 };
    const b = { x: 600, y: 0 };
    const pin = { x: 60, y: 40 };
    const rope = P.makeRope(a, b);
    for (let i = 0; i < 400; i++) P.stepRope(rope, a, b, [], pin);
    const pts = P.ropePoints(rope);
    const k = P.pinIndex(rope.n, a, b, pin);
    expect(pts[k]).toEqual(pin);
    // trecho a→tie: nenhuma partícula se afasta muito do segmento
    for (const p of pts.slice(0, k)) expect(Math.hypot(p.x - 30, p.y - 20)).toBeLessThan(80);
  });
});
