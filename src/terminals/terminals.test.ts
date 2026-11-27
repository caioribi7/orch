import { describe, expect, it } from "vitest";
import { AttentionTracker, QUIET_MS } from "./attention";
import { smartCopy } from "./text";
import { executableOf, presetById } from "./presets";

describe("atenção", () => {
  it("banner do shell sem Enter não pede atenção", () => {
    const a = new AttentionTracker();
    a.output(1000);
    expect(a.needsAttention(1000 + QUIET_MS * 2)).toBe(false);
  });

  it("saída depois do Enter + silêncio pede atenção", () => {
    const a = new AttentionTracker();
    a.submit(1000);
    a.output(1200);
    expect(a.needsAttention(1200 + QUIET_MS - 1)).toBe(false);
    expect(a.needsAttention(1200 + QUIET_MS)).toBe(true);
  });

  it("ver o terminal ou digitar de novo zera", () => {
    const a = new AttentionTracker();
    a.submit(0);
    a.output(10);
    a.seen();
    expect(a.needsAttention(99_999)).toBe(false);
    a.output(20);
    a.submit(30);
    expect(a.needsAttention(99_999)).toBe(false);
  });
});

describe("smart copy", () => {
  it("remove indentação comum e espaços finais", () => {
    expect(smartCopy("    if x:   \n        y()\n    z  ")).toBe("if x:\n    y()\nz");
  });
});

describe("presets", () => {
  it("executável é a primeira palavra", () => {
    expect(executableOf("  aider --model x")).toBe("aider");
  });
  it("preset desconhecido cai no shell", () => {
    expect(presetById("nope").id).toBe("shell");
  });
});
