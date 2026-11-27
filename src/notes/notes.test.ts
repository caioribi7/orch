import { describe, expect, it } from "vitest";
import { renderMarkdown, tableToMarkdown, tableToTsv } from "./markdown";
import { isAbsolutePath, titleFromText } from "./noteStore";

describe("notas", () => {
  it("titleFromText pega a primeira linha sem marcação", () => {
    expect(titleFromText("\n\n# Plano do **sprint**\ntexto")).toBe("Plano do sprint");
    expect(titleFromText("- item")).toBe("item");
    expect(titleFromText("   ")).toBe("");
  });

  it("isAbsolutePath", () => {
    expect(isAbsolutePath("C:\\x\\a.png")).toBe(true);
    expect(isAbsolutePath("/home/a.png")).toBe(true);
    expect(isAbsolutePath("assets/a.png")).toBe(false);
  });

  it("renderiza KaTeX, tabela, tarefas e Mermaid (placeholder)", () => {
    const html = renderMarkdown("$x^2$\n\n| a | b |\n|---|---|\n| 1 | 2 |\n\n- [x] feito\n\n```mermaid\ngraph TD; A-->B\n```");
    expect(html).toContain("katex");
    expect(html).toContain("<table");
    expect(html).toContain('type="checkbox"');
    expect(html).toContain("mermaid-src");
  });

  it("limpa HTML perigoso e resolve imagens", () => {
    const html = renderMarkdown('<script>alert(1)</script>\n\n[x](javascript:alert(1))\n\n![i](assets/a.png)', (s) => `orch://${s}`);
    expect(html).not.toContain("<script");
    expect(html).not.toMatch(/href="javascript:/);
    expect(html).toContain('src="orch://assets/a.png"');
  });

  it("tabela vira Markdown e TSV", () => {
    const div = document.createElement("div");
    div.innerHTML = renderMarkdown("| a | b |\n|---|---|\n| 1 | 2 |");
    const table = div.querySelector("table")!;
    expect(tableToTsv(table)).toBe("a\tb\n1\t2");
    expect(tableToMarkdown(table)).toContain("| a | b |");
  });
});

describe("título automático", () => {
  it("ignora imagens e usa o texto dos links", () => {
    expect(titleFromText("![](assets/a.png)\n\nPlano")).toBe("Plano");
    expect(titleFromText("Ver [docs](https://x.dev)")).toBe("Ver docs");
  });
});
