import { describe, expect, it } from "vitest";
import { boundsOf, fitBounds, screenToWorld, worldToScreen, zoomAt, clampZoom, MAX_ZOOM } from "./camera";
import { magneticSnap, snapToGrid } from "./snap";
import * as ops from "./ops";
import type { CanvasDoc } from "@/core/model";

const cam = { x: 100, y: 50, zoom: 2 };

describe("camera", () => {
  it("screen ↔ world são inversas", () => {
    const w = screenToWorld(cam, { x: 300, y: 250 });
    expect(w).toEqual({ x: 100, y: 100 });
    expect(worldToScreen(cam, w)).toEqual({ x: 300, y: 250 });
  });

  it("zoomAt mantém o ponto sob o cursor parado", () => {
    const anchor = { x: 400, y: 300 };
    const before = screenToWorld(cam, anchor);
    const next = zoomAt(cam, anchor, 0.5);
    const after = screenToWorld(next, anchor);
    expect(after.x).toBeCloseTo(before.x);
    expect(after.y).toBeCloseTo(before.y);
  });

  it("limita o zoom", () => {
    expect(clampZoom(99)).toBe(MAX_ZOOM);
  });

  it("fitBounds centraliza e não passa de 100%", () => {
    const c = fitBounds({ x: 0, y: 0, w: 100, h: 100 }, 1000, 800);
    expect(c.zoom).toBe(1);
    const center = screenToWorld(c, { x: 500, y: 400 });
    expect(center.x).toBeCloseTo(50);
    expect(center.y).toBeCloseTo(50);
  });

  it("boundsOf une retângulos", () => {
    expect(boundsOf([])).toBeNull();
    expect(boundsOf([{ x: 0, y: 0, w: 10, h: 10 }, { x: 20, y: -5, w: 5, h: 5 }])).toEqual({ x: 0, y: -5, w: 25, h: 15 });
  });
});

describe("snap", () => {
  it("grade de 20", () => {
    expect(snapToGrid(29)).toBe(20);
    expect(snapToGrid(31)).toBe(40);
  });

  it("magnético gruda a borda esquerda na do vizinho", () => {
    const r = magneticSnap({ x: 104, y: 300, w: 50, h: 50 }, [{ x: 100, y: 0, w: 80, h: 80 }], 8);
    expect(r.dx).toBe(-4);
    expect(r.guides.some((g) => g.axis === "x" && g.at === 100)).toBe(true);
  });

  it("magnético não faz nada longe demais", () => {
    const r = magneticSnap({ x: 500, y: 500, w: 50, h: 50 }, [{ x: 0, y: 0, w: 80, h: 80 }], 8);
    expect(r).toMatchObject({ dx: 0, dy: 0 });
  });
});

describe("ops", () => {
  const base = (): CanvasDoc => {
    const a = { ...ops.makeNode("note", { x: 0, y: 0 }, "A"), id: "a" };
    const b = { ...ops.makeNode("terminal", { x: 400, y: 0 }, "B"), id: "b" };
    return ops.addNode(ops.addNode({ nodes: {}, order: [] }, a), b);
  };

  it("makeNode encaixa na grade", () => {
    const n = ops.makeNode("note", { x: 13, y: 27 }, "x");
    expect([n.x, n.y]).toEqual([20, 20]);
  });

  it("duplicate cria cópias deslocadas e novas ids", () => {
    const r = ops.duplicate(base(), ["a"]);
    expect(r.ids).toHaveLength(1);
    expect(r.ids[0]).not.toBe("a");
    expect(r.doc.nodes[r.ids[0]!]!.x).toBe(40);
    expect(r.doc.order.at(-1)).toBe(r.ids[0]);
  });

  it("removeNodes tira do mapa e da ordem", () => {
    const d = ops.removeNodes(base(), ["a"]);
    expect(d.nodes.a).toBeUndefined();
    expect(d.order).toEqual(["b"]);
  });

  it("bringToFront / sendToBack mudam a ordem", () => {
    expect(ops.bringToFront(base(), ["a"]).order).toEqual(["b", "a"]);
    expect(ops.sendToBack(base(), ["b"]).order).toEqual(["b", "a"]);
  });

  it("resize pelo canto noroeste respeita o tamanho mínimo", () => {
    const r = ops.resizeRect({ x: 0, y: 0, w: 200, h: 200 }, "nw", 500, 500, false);
    expect(r.w).toBeGreaterThanOrEqual(120);
    expect(r.x + r.w).toBe(200);
  });

  it("nudge não mexe em nó travado", () => {
    let d = base();
    d = ops.updateNodes(d, ["a"], (n) => ({ ...n, locked: true }));
    d = ops.nudge(d, ["a", "b"], 20, 0);
    expect(d.nodes.a!.x).toBe(0);
    expect(d.nodes.b!.x).toBe(420);
  });
});
