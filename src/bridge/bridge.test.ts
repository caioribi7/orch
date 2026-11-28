import { describe, expect, it } from "vitest";
import type { CanvasDoc, CanvasNode } from "@/core/model";
import { connect } from "@/canvas/cables/edges";
import { findAgentQ, findPeer, findRoleQ, parseArgs, reachable } from "./commands";
import { makeSquad } from "@/canvas/squads";
import { diaryLine } from "./diary";
import { linksOf } from "@/canvas/cables/links";
import { roleText } from "@/terminals/roles";

const node = (id: string, title: string, kind: CanvasNode["kind"] = "terminal", extra: Partial<CanvasNode> = {}): CanvasNode => ({
  id, kind, title, x: 0, y: 0, w: 200, h: 100, ...extra,
});

describe("ponte: comandos", () => {
  it("parseArgs separa --wait e --force", () => {
    expect(parseArgs(["ask", "Rev", "oi", "--wait", "30", "--force"])).toEqual({ pos: ["ask", "Rev", "oi"], wait: 30, force: true, opt: {} });
    expect(parseArgs(["recruit", "Tester", "--agent", "codex", "--task", "run tests", "--odd"]).opt).toEqual({ agent: "codex", task: "run tests" });
    expect(parseArgs(["recruit", "Tester", "--odd"]).pos).toEqual(["recruit", "Tester", "--odd"]);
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

  it("squad: colegas se alcançam e herdam os cabos; squad ligada dá acesso aos membros", () => {
    const t = (id: string, title: string) => node(id, title, "terminal", { term: { preset: "claude", command: "claude", cwd: "", env: { kind: "local", target: "" }, fontSize: 13 } });
    const nodes = [t("a", "A"), t("b", "B"), t("c", "C"), node("n", "Plan", "note"), t("z", "Z")];
    let doc: CanvasDoc = { nodes: Object.fromEntries(nodes.map((n) => [n.id, n])), order: ["a", "b", "c", "n", "z"] };
    doc = connect(doc, "a", ["n"]).doc;
    const s = makeSquad(doc, ["a", "b"], "S");
    doc = connect(s.doc, "z", [s.id!]).doc;
    expect(reachable(doc, "b").map((n) => n.id).sort()).toEqual(["a", "n", "z"]);
    expect(reachable(doc, "z").map((n) => n.id).sort()).toEqual(["a", "b"]);
    expect(reachable(doc, "c")).toEqual([]);
  });

  it("acha papel e agente por nome", () => {
    const roles = [
      { id: "lead", name: "Lead", color: "#fff", instructions: "" },
      { id: "x", name: "Reviewer", color: "#fff", instructions: "" },
      { id: "y", name: "Revisor UX", color: "#fff", instructions: "" },
    ];
    expect((findRoleQ(roles, "reviewer") as { id: string }).id).toBe("x");
    expect(findRoleQ(roles, "rev")).toMatch(/no role/);
    expect((findRoleQ(roles, "lea") as { id: string }).id).toBe("lead");
    expect(findAgentQ("Claude Code")).toBe("claude");
    expect(findAgentQ("codex")).toBe("codex");
    expect(findAgentQ("shell")).toBeNull();
  });

  it("diário, ligações entre workspaces e instruções do Lead", () => {
    expect(diaryLine("Lead*", "fez\n a coisa", new Date(2026, 10, 28, 9, 5))).toBe("- 2026-11-28 09:05 · **Lead**: fez a coisa");
    const links = [{ id: "l", a: { ws: "w1", node: "a" }, b: { ws: "w2", node: "b" } }];
    expect(linksOf(links, "w2", "b")[0]!.other).toEqual({ ws: "w1", node: "a" });
    expect(linksOf(links, "w1", "b")).toEqual([]);
    expect(roleText(null, {})).toBe("");
    expect(roleText(null, { lead: true })).toMatch(/orch recruit/);
    expect(roleText({ id: "r", name: "Rev", color: "#fff", instructions: "Revise." }, { prompt: "Só o login." })).toBe("# Rev\n\nRevise.\n\nSó o login.\n");
  });
});
