import { describe, expect, it } from "vitest";
import { folderState, parseDiff, parseStatus, providerOf, rel, singleLinePatch, slug } from "./git";

describe("git: parsers", () => {
  it("status porcelain", () => {
    const s = parseStatus(" M src/a.ts\nA  b.ts\n?? new.md\nUU c.ts\nR  old.ts -> d/new.ts\n");
    expect(s.get("src/a.ts")).toEqual({ state: "M", staged: false });
    expect(s.get("b.ts")).toEqual({ state: "A", staged: true });
    expect(s.get("new.md")?.state).toBe("?");
    expect(s.get("c.ts")).toEqual({ state: "U", staged: false });
    expect(s.get("d/new.ts")?.state).toBe("R");
    expect(folderState(s, "src")).toBe("M");
    expect(folderState(s, "")).toBe("U");
    expect(folderState(s, "zzz")).toBeUndefined();
  });

  it("diff e patch de uma linha", () => {
    const d = parseDiff("diff --git a/x.txt b/x.txt\nindex 1..2 100644\n--- a/x.txt\n+++ b/x.txt\n@@ -1,3 +1,3 @@\n a\n-b\n+B\n c\n");
    expect(d[0]!.path).toBe("x.txt");
    expect(d[0]!.lines.map((l) => l.kind)).toEqual(["meta", "meta", "meta", "hunk", "ctx", "del", "add", "ctx"]);
    const body = d[0]!.lines.slice(4);
    // Só a adição: a remoção vira contexto.
    expect(singleLinePatch("x.txt", "@@ -1,3 +1,3 @@", body, 2)).toBe("diff --git a/x.txt b/x.txt\n--- a/x.txt\n+++ b/x.txt\n@@ -1,3 +1,4 @@\n a\n b\n+B\n c\n");
    // Só a remoção: a adição some.
    expect(singleLinePatch("x.txt", "@@ -1,3 +1,3 @@", body, 1)).toBe("diff --git a/x.txt b/x.txt\n--- a/x.txt\n+++ b/x.txt\n@@ -1,3 +1,2 @@\n a\n-b\n c\n");
  });

  it("utilidades", () => {
    expect(providerOf("git@github.com:a/b.git")).toBe("github");
    expect(providerOf("https://gitlab.example.com/a/b")).toBe("gitlab");
    expect(slug("Correção do Login!")).toBe("correcao-do-login");
    expect(rel("C:\\p\\", "C:\\p\\src\\a.ts")).toBe("src/a.ts");
  });
});
