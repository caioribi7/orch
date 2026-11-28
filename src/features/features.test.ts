import { describe, expect, it } from "vitest";
import type { CanvasDoc } from "@/core/model";
import { expandPills, extractReply, fold, fuzzyFilter, fuzzyScore, isBigPaste, isDue, pillToken, resolveDoc, splitChain, stripDoc } from "./pure";

describe("passo 5: funções puras", () => {
  it("fuzzy sem acento e sem caixa", () => {
    expect(fold("Ação")).toBe("acao");
    expect(fuzzyScore("acao", "Nova Ação")).not.toBeNull();
    expect(fuzzyScore("xyz", "Reviewer")).toBeNull();
    const list = ["Frontend @ Site", "Reviewer @ API", "Revisor UX"];
    expect(fuzzyFilter("rvw", list, (s) => s)).toEqual(["Reviewer @ API"]);
    expect(fuzzyFilter("rev", list, (s) => s)).toHaveLength(2);
    expect(fuzzyFilter("api", list, (s) => s)).toEqual(["Reviewer @ API"]);
    expect(fuzzyFilter("", list, (s) => s)).toHaveLength(3);
  });

  it("extrai a resposta do agente do buffer", () => {
    const lines = ["$ old", "╭────╮", "│ > corrija o login │", "╰────╯", "", "● Corrigi o login.", "  Testes passam.", "", "╭────╮", "│ >  │", "╰────╯"];
    expect(extractReply(lines, "corrija o login")).toBe("● Corrigi o login.\n  Testes passam.");
  });

  it("pílulas de colagem", () => {
    const big = "a\nb\nc";
    expect(isBigPaste(big)).toBe(true);
    expect(isBigPaste("curto")).toBe(false);
    const tok = pillToken(1, big);
    expect(tok).toBe("[paste #1 · 3 lines]");
    expect(expandPills(`veja ${tok} ok`, [big])).toBe("veja a\nb\nc ok");
  });

  it("rotinas: && e vencimento", () => {
    expect(splitChain('rode os testes && "a && b" && relate')).toEqual(["rode os testes", '"a && b"', "relate"]);
    expect(isDue({ everyMin: 10, lastRun: 0 }, 10 * 60_000)).toBe(true);
    expect(isDue({ everyMin: 10, lastRun: 0, paused: true }, 10 * 60_000)).toBe(false);
    expect(isDue({ everyMin: 10, lastRun: 1 }, 5 * 60_000)).toBe(false);
  });

  it("blueprint tira o pessoal e volta os caminhos", () => {
    const doc: CanvasDoc = {
      order: ["t", "f", "g"],
      nodes: {
        t: { id: "t", kind: "terminal", title: "T", x: 0, y: 0, w: 1, h: 1, term: { preset: "claude", command: "claude", cwd: "C:/p/src", env: { kind: "ssh", target: "me@host" }, fontSize: 13 } },
        f: { id: "f", kind: "file", title: "F", x: 0, y: 0, w: 1, h: 1, file: { path: "D:/secret/x.png" } },
        g: { id: "g", kind: "fileTree", title: "G", x: 0, y: 0, w: 1, h: 1, file: { path: "C:\\p" } },
      },
    };
    const s = stripDoc(doc, "C:\\p");
    expect(s.nodes.t!.term!.env).toEqual({ kind: "local", target: "" });
    expect(s.nodes.t!.term!.cwd).toBe("./src");
    expect(s.nodes.f!.file).toBeUndefined();
    expect(s.nodes.g!.file!.path).toBe(".");
    const r = resolveDoc(s, "/home/u/q");
    expect(r.nodes.t!.term!.cwd).toBe("/home/u/q/src");
    expect(r.nodes.g!.file!.path).toBe("/home/u/q");
  });
});
