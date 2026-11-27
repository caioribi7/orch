import { describe, expect, it } from "vitest";
import type { CanvasDoc, CanvasNode } from "@/core/model";
import { connect } from "@/canvas/cables/edges";
import { findPeer, parseArgs, reachable } from "./commands";

const node = (id: string, title: string, kind: CanvasNode["kind"] = "terminal", extra: Partial<CanvasNode> = {}): CanvasNode => ({
  id, kind, title, x: 0, y: 0, w: 200, h: 100, ...extra,
});

describe("ponte: comandos", () => {
  it("parseArgs separa --wait e --force", () => {
    expect(parseArgs(["ask", "Rev", "oi", "--wait", "30", "--force"])).toEqual({ pos: ["ask", "Rev", "oi"], wait: 30, force: true });
    expect(parseArgs(["list"]).wait).toBeUndefined();
  });

  it("só alcança quem está ligado; binder ligado dá acesso às páginas", () => {
    const nodes = [
      node("me", "Lead"),
      node("r", "Reviewer"),
      node("x", "Solto"),
      node("b", "Sprint", "binder", { binder: { pages: ["p"] } }),
      node("p", "Plano", "note"),
    ];
    let doc: CanvasDoc = { nodes: Object.fromEntries(nodes.map((n) => [n.id, n])), order: ["me", "r", "x", "b"] };
    doc = connect(doc, "me", ["r", "b"]).doc;
    const list = reachable(doc, "me").map((n) => n.id);
    expect(list).toEqual(["r", "b", "p"]);
    expect(list).not.toContain("x");
  });

  it("findPeer por número, nome, prefixo e ambiguidade", () => {
    const list = [node("1", "Reviewer"), node("2", "Revisor 2"), node("3", "Frontend")];
    expect((findPeer(list, "3") as CanvasNode).id).toBe("3");
    expect((findPeer(list, "frontend") as CanvasNode).id).toBe("3");
    expect((findPeer(list, "front") as CanvasNode).id).toBe("3");
    expect(findPeer(list, "rev")).toMatch(/ambiguous/);
    expect(findPeer(list, "zzz")).toMatch(/no wired node/);
  });
});
