import { describe, expect, it } from "vitest";
import { emptyHistory, record, redo, undo, HISTORY_LIMIT } from "./history";
import { eventToCombo, dispatchShortcut } from "./shortcuts";
import { migrateCanvas, migrateState, defaultState } from "./migrations";

describe("history", () => {
  it("desfaz e refaz", () => {
    let h = record(emptyHistory<number>(), 1);
    const u = undo(h, 2)!;
    expect(u.value).toBe(1);
    h = u.history;
    const r = redo(h, 1)!;
    expect(r.value).toBe(2);
  });

  it("gravar algo novo apaga o futuro", () => {
    const h = undo(record(emptyHistory<number>(), 1), 2)!.history;
    expect(record(h, 1).future).toHaveLength(0);
  });

  it("tem limite", () => {
    let h = emptyHistory<number>();
    for (let i = 0; i < HISTORY_LIMIT + 50; i++) h = record(h, i);
    expect(h.past).toHaveLength(HISTORY_LIMIT);
  });

  it("nada para desfazer devolve null", () => {
    expect(undo(emptyHistory<number>(), 0)).toBeNull();
  });
});

const ev = (o: Partial<KeyboardEvent>) =>
  ({ key: "", code: "", ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, ...o }) as KeyboardEvent;

describe("shortcuts", () => {
  it("normaliza combinações", () => {
    expect(eventToCombo(ev({ key: "z", code: "KeyZ", ctrlKey: true }))).toBe("Mod+Z");
    expect(eventToCombo(ev({ key: "Z", code: "KeyZ", ctrlKey: true, shiftKey: true }))).toBe("Mod+Shift+Z");
    expect(eventToCombo(ev({ key: "!", code: "Digit1", ctrlKey: true, shiftKey: true }))).toBe("Mod+Shift+1");
    expect(eventToCombo(ev({ key: "+", code: "Equal", ctrlKey: true }))).toBe("Mod+=");
  });

  it("despacha para o handler certo", () => {
    let called = "";
    const e = Object.assign(ev({ key: "d", code: "KeyD", ctrlKey: true }), { target: null, preventDefault() {} });
    const ok = dispatchShortcut(e, { "canvas.duplicate": () => (called = "dup") });
    expect(ok).toBe(true);
    expect(called).toBe("dup");
  });

  it("tecla única não dispara enquanto digita", () => {
    const input = document.createElement("input");
    const e = Object.assign(ev({ key: "t", code: "KeyT" }), { target: input, preventDefault() {} });
    expect(dispatchShortcut(e, { "tool.terminal": () => {} })).toBe(false);
  });
});

describe("migrations", () => {
  it("lixo vira estado padrão válido", () => {
    const s = migrateState({ nonsense: true });
    expect(s.hubs.length).toBeGreaterThan(0);
    expect(s.workspaces.every((w) => s.hubs.some((h) => h.id === w.hubId))).toBe(true);
  });

  it("mantém um estado válido", () => {
    const d = defaultState();
    expect(migrateState(JSON.parse(JSON.stringify(d)))).toEqual(d);
  });

  it("canvas: reconcilia ordem e nós", () => {
    const c = migrateCanvas({
      version: 1,
      doc: { nodes: { a: { id: "a", kind: "note", x: 0, y: 0, w: 100, h: 100, title: "A" } }, order: ["a", "fantasma"] },
      camera: { x: 0, y: 0, zoom: "x" },
    });
    expect(c.doc.order).toEqual(["a"]);
    expect(c.camera.zoom).toBe(1);
  });
});
