import { describe, expect, it } from "vitest";
import { type Pt, bboxOf, denormalizePen, normalizePen, recognize, shapePath, simplify, strokeOutline } from "./geometry";
import { buildDrawing, shapeBox, snapAngle } from "./build";
import { stepWidth } from "./drawStore";
import type { DrawConfig } from "@/core/model";

/** Pontos ao longo de um polígono (fechado), com `n` pontos por lado. */
function along(corners: [number, number][], n = 12): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i < corners.length; i++) {
    const [ax, ay] = corners[i]!;
    const [bx, by] = corners[(i + 1) % corners.length]!;
    for (let k = 0; k < n; k++) out.push({ x: ax + ((bx - ax) * k) / n, y: ay + ((by - ay) * k) / n });
  }
  out.push({ x: corners[0]![0] + 2, y: corners[0]![1] + 1 });
  return out;
}

const circle = (cx: number, cy: number, rx: number, ry: number, n = 40): Pt[] =>
  Array.from({ length: n + 1 }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    return { x: cx + Math.cos(a) * rx, y: cy + Math.sin(a) * ry };
  });

const style: DrawConfig = { shape: "rect", stroke: "#fff", width: 3, fill: "none", radius: 0 };

describe("Smart Draw", () => {
  it("linha reta", () => {
    const pts = Array.from({ length: 20 }, (_, i) => ({ x: i * 10, y: 100 + (i % 2) }));
    expect(recognize(pts)?.shape).toBe("line");
  });

  it("retângulo, elipse, triângulo e losango", () => {
    expect(recognize(along([[0, 0], [200, 0], [200, 120], [0, 120]]))?.shape).toBe("rect");
    expect(recognize(circle(100, 100, 90, 60))?.shape).toBe("ellipse");
    expect(recognize(along([[100, 0], [200, 170], [0, 170]]))?.shape).toBe("triangle");
    expect(recognize(along([[100, 0], [200, 100], [100, 200], [0, 100]]))?.shape).toBe("diamond");
  });

  it("rabisco aberto fica como pincel", () => {
    const zig = Array.from({ length: 30 }, (_, i) => ({ x: i * 8, y: i % 2 ? 0 : 60 }));
    expect(recognize(zig)).toBeNull();
    expect(recognize([{ x: 0, y: 0 }, { x: 2, y: 2 }])).toBeNull();
  });
});

describe("geometria", () => {
  it("formas fechadas geram caminhos SVG", () => {
    for (const s of ["rect", "ellipse", "diamond", "triangle", "hexagon", "star", "cloud", "blockArrow"] as const) {
      const d = shapePath(s, 200, 120, 2, 10);
      expect(d.startsWith("M")).toBe(true);
      expect(d.endsWith("Z")).toBe(true);
      expect(d).not.toContain("NaN");
    }
    expect(shapePath("rect", 100, 50, 2, 8)).toContain("A8 8");
  });

  it("contorno do pincel e simplificação", () => {
    const pts = Array.from({ length: 10 }, (_, i) => ({ x: i * 10, y: 0, p: 0.5 }));
    expect(strokeOutline(pts, 4)).toMatch(/^M.*Z$/);
    expect(simplify(pts, 1)).toHaveLength(2);
    expect(strokeOutline([{ x: 5, y: 5 }], 4)).toContain("a");
  });

  it("normalizar e voltar mantém os pontos", () => {
    const pts = [{ x: 10, y: 20, p: 0.5 }, { x: 110, y: 70, p: 1 }];
    const box = bboxOf(pts);
    const back = denormalizePen(normalizePen(pts, box), box.w, box.h, 0);
    expect(back[1]).toEqual({ x: 100, y: 50, p: 1 });
  });
});

describe("criar desenho", () => {
  it("forma: arrastar define a caixa; clique usa o padrão; Shift = quadrado", () => {
    expect(shapeBox({ x: 100, y: 100 }, { x: 40, y: 20 }, false)).toEqual({ x: 40, y: 20, w: 60, h: 80 });
    expect(shapeBox({ x: 0, y: 0 }, { x: 2, y: 2 }, false)).toMatchObject({ w: 160, h: 120 });
    expect(shapeBox({ x: 0, y: 0 }, { x: 50, y: 20 }, true)).toMatchObject({ w: 50, h: 50 });
  });

  it("seta com folga para a ponta e Shift trava em 45°", () => {
    const n = buildDrawing("arrow", style, [{ x: 0, y: 0 }, { x: 100, y: 0 }], { smart: false, square: false, title: "S" })!;
    expect(n.kind).toBe("drawing");
    expect(n.draw?.shape).toBe("arrow");
    expect(n.w).toBeGreaterThan(100);
    expect(n.draw?.points).toEqual([0, 0.5, 1, 0.5]);
    const s = snapAngle({ x: 0, y: 0 }, { x: 100, y: 90 });
    expect(Math.abs(s.x - s.y)).toBeLessThan(0.001);
    expect(buildDrawing("line", style, [{ x: 0, y: 0 }, { x: 2, y: 0 }], { smart: false, square: false, title: "" })).toBeNull();
  });

  it("pincel com Smart Draw vira forma; sem, fica traço", () => {
    const rect = along([[0, 0], [200, 0], [200, 120], [0, 120]]);
    expect(buildDrawing("pen", style, rect, { smart: true, square: false, title: "" })?.draw?.shape).toBe("rect");
    const pen = buildDrawing("pen", style, rect, { smart: false, square: false, title: "" })!;
    expect(pen.draw?.shape).toBe("pen");
    expect(pen.draw!.points!.length).toBe(rect.length * 3);
  });

  it("[ e ] andam na lista de espessuras", () => {
    expect(stepWidth(3, 1)).toBe(4);
    expect(stepWidth(3, -1)).toBe(2);
    expect(stepWidth(16, 1)).toBe(16);
    expect(stepWidth(1, -1)).toBe(1);
  });
});
