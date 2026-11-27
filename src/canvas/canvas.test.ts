import { describe, expect, it } from "vitest";
import { boundsOf, fitBounds, screenToWorld, worldToScreen, zoomAt, clampZoom, MAX_ZOOM } from "./camera";
import { magneticSnap, snapToGrid } from "./snap";
import * as ops from "./ops";
import * as org from "./organize";
import type { CanvasDoc, CanvasNode } from "@/core/model";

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

describe("organize", () => {
  const node = (id: string, x: number, y: number, w = 100, h = 100): CanvasNode => ({ id, kind: "note", x, y, w, h, title: id });
  const docOf = (...ns: CanvasNode[]): CanvasDoc => ns.reduce((d, n) => ops.addNode(d, n), { nodes: {}, order: [] } as CanvasDoc);

  it("makeGroup cria moldura em volta dos membros e normalizeGroups ajusta ao mover", () => {
    const d = docOf(node("a", 0, 0), node("b", 200, 100));
    const { doc, id } = org.makeGroup(d, ["a", "b"], "G");
    const g = doc.nodes[id!]!;
    expect(g).toMatchObject({ kind: "group", x: -org.GROUP_PAD, y: -org.GROUP_PAD, w: 300 + 2 * org.GROUP_PAD, h: 200 + 2 * org.GROUP_PAD });
    expect(doc.order[0]).toBe(id);
    const moved = org.normalizeGroups(ops.updateNodes(doc, ["b"], (n) => ({ ...n, x: 400 })));
    expect(moved.nodes[id!]!.w).toBe(500 + 2 * org.GROUP_PAD);
    expect(org.normalizeGroups(doc)).toBe(doc);
  });

  it("grupo com um membro só se desfaz; ungroup remove a moldura", () => {
    const { doc, id } = org.makeGroup(docOf(node("a", 0, 0), node("b", 200, 0)), ["a", "b"], "G");
    const after = org.normalizeGroups(ops.removeNodes(doc, ["b"]));
    expect(after.nodes[id!]).toBeUndefined();
    const u = org.ungroup(doc, ["a"]);
    expect(u.doc.nodes[id!]).toBeUndefined();
    expect(u.members.sort()).toEqual(["a", "b"]);
    expect(org.makeGroup(docOf(node("a", 0, 0)), ["a"], "G").id).toBeNull();
  });

  it("align e distribute", () => {
    const d = docOf(node("a", 0, 0), node("b", 50, 300, 200), node("c", 500, 40));
    const left = org.align(d, ["a", "b", "c"], "left");
    expect(["a", "b", "c"].map((id) => left.nodes[id]!.x)).toEqual([0, 0, 0]);
    const bottom = org.align(d, ["a", "b", "c"], "bottom");
    expect(["a", "b", "c"].map((id) => bottom.nodes[id]!.y)).toEqual([300, 300, 300]);
    const dist = org.distribute(docOf(node("a", 0, 0), node("b", 120, 0), node("c", 600, 0)), ["a", "b", "c"], "x");
    expect(dist.nodes.b!.x).toBe(300);
    expect(org.distribute(d, ["a", "b"], "x")).toBe(d);
  });

  it("tidy em grade, linha e coluna sem sobreposição", () => {
    const d = docOf(node("a", 0, 0), node("b", 900, 0), node("c", 0, 900), node("d", 900, 900, 300));
    const ids = ["a", "b", "c", "d"];
    const grid = org.tidy(d, ids, "grid");
    expect(grid.nodes.b!.x).toBe(100 + org.TIDY_GAP);
    expect(grid.nodes.c!.y).toBe(100 + org.TIDY_GAP);
    const row = org.tidy(d, ids, "row");
    expect(new Set(ids.map((id) => row.nodes[id]!.y)).size).toBe(1);
    const col = org.tidy(d, ids, "column");
    expect(new Set(ids.map((id) => col.nodes[id]!.x)).size).toBe(1);
  });

  it("copiar/colar: payload válido, ids novos e grupo apontando para as cópias", () => {
    const { doc, id } = org.makeGroup(docOf(node("a", 0, 0), node("b", 200, 0)), ["a", "b"], "G");
    const payload = org.copyPayload(doc, [id!]);
    expect(payload.nodes).toHaveLength(3);
    const parsed = org.parsePayload(JSON.stringify(payload))!;
    expect(org.parsePayload("oi")).toBeNull();
    expect(org.parsePayload('{"orch":"outra coisa","nodes":[]}')).toBeNull();
    const r = org.pasteNodes(doc, parsed.nodes, { x: 1000, y: 1000 });
    expect(r.ids).toHaveLength(3);
    expect(r.ids.some((x) => ["a", "b", id].includes(x))).toBe(false);
    const g = Object.values(r.doc.nodes).find((n) => n.kind === "group" && n.id !== id)!;
    expect(g.group!.members.every((m) => r.ids.includes(m))).toBe(true);
    const copyA = r.doc.nodes[g.group!.members[0]!]!;
    expect(copyA.note?.copyFrom?.id).toBe("a");
    expect(copyA.x).toBe(1000);
  });
});

describe("binders", () => {
  const note = (id: string, x = 0, y = 0): CanvasNode => ({ id, kind: "note", x, y, w: 300, h: 200, title: id });
  const base = (): CanvasDoc => ({ nodes: { a: note("a"), b: note("b", 400), c: note("c", 800) }, order: ["a", "b", "c"] });

  it("makeBinder esconde as notas (fora do order) e ativa a primeira", () => {
    const { doc, id } = org.makeBinder(base(), ["a", "b"], "B");
    const b = doc.nodes[id!]!;
    expect(b.binder?.pages).toEqual(["a", "b"]);
    expect(b.binder?.active).toBe("a");
    expect(doc.order).toEqual(["c", id]);
    expect(doc.nodes.a).toBeDefined();
    expect(org.normalizeDoc(doc)).toBe(doc);
  });

  it("uma nota só fica em um binder", () => {
    const one = org.makeBinder(base(), ["a", "b"], "B1");
    const two = org.makeBinder(one.doc, ["c"], "B2");
    const moved = org.addToBinder(two.doc, two.id!, ["a"]);
    expect(moved.nodes[one.id!]!.binder?.pages).toEqual(["b"]);
    expect(moved.nodes[two.id!]!.binder?.pages).toEqual(["c", "a"]);
  });

  it("tirar a página devolve a nota ao canvas; reordenar abas", () => {
    const { doc, id } = org.makeBinder(base(), ["a", "b", "c"], "B");
    const r = org.reorderPage(doc, id!, "c", 0);
    expect(r.nodes[id!]!.binder?.pages).toEqual(["c", "a", "b"]);
    const out = org.removeFromBinder(r, id!, "a", { x: 1000, y: 500 });
    expect(out.order).toContain("a");
    expect(out.nodes.a).toMatchObject({ x: 1000, y: 500 });
    expect(out.nodes[id!]!.binder?.pages).toEqual(["c", "b"]);
  });

  it("apagar o binder devolve as notas; binder vazio continua existindo", () => {
    const { doc, id } = org.makeBinder(base(), ["a", "b"], "B");
    const gone = org.normalizeDoc(ops.removeNodes(doc, [id!]));
    expect(gone.order.sort()).toEqual(["a", "b", "c"]);
    const empty = org.removeFromBinder(org.removeFromBinder(doc, id!, "a", { x: 0, y: 0 }), id!, "b", { x: 0, y: 0 });
    expect(empty.nodes[id!]!.binder?.pages).toEqual([]);
    expect(empty.order).toContain(id);
  });

  it("copiar/colar leva as páginas com ids novos", () => {
    const { doc, id } = org.makeBinder(base(), ["a", "b"], "B");
    const p = org.copyPayload(doc, [id!]);
    expect(p.nodes).toHaveLength(3);
    const r = org.pasteNodes(doc, p.nodes, { x: 2000, y: 0 });
    const copy = Object.values(r.doc.nodes).find((n) => n.kind === "binder" && n.id !== id)!;
    expect(copy.binder?.pages).toHaveLength(2);
    expect(copy.binder?.pages.some((x) => x === "a" || x === "b")).toBe(false);
    expect(r.doc.order).not.toContain(copy.binder!.pages[0]);
    expect(r.ids).toEqual([copy.id]);
  });

  it("grupo ignora nota que entrou num binder", () => {
    const g = org.makeGroup(base(), ["a", "b", "c"], "G");
    const { doc } = org.makeBinder(g.doc, ["a"], "B");
    expect(doc.nodes[g.id!]!.group?.members).toEqual(["b", "c"]);
  });
});
