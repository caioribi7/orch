import { describe, expect, it } from "vitest";
import { auditVerdict, clean, isSafeSkill, parseSearch, skillInstallCommand } from "./SkillStore";
import { installCommand, installFor } from "@/terminals/install";

describe("loja de skills: dados da API são não confiáveis", () => {
  it("aceita owner/repo e nomes de skill normais", () => {
    expect(isSafeSkill({ source: "vercel-labs/agent-skills", skillId: "vercel-react-best-practices" })).toBe(true);
  });

  it("recusa qualquer coisa que possa virar comando de shell", () => {
    for (const source of ["a/b; rm -rf ~", "a/b && x", "a/$(whoami)", "a/`id`", "../etc", "a b/c", "a/b|c", "a/../b", "-g/x"]) {
      expect(isSafeSkill({ source, skillId: "ok" })).toBe(false);
    }
    for (const skillId of ["x;y", "x y", "$HOME", "x'y", 'x"y', "-rf", "x\ny"]) {
      expect(isSafeSkill({ source: "a/b", skillId })).toBe(false);
    }
  });

  it("parseSearch descarta itens inseguros e limpa sequências de escape", () => {
    const hits = parseSearch({
      skills: [
        { id: "a/b/ok", source: "a/b", skillId: "ok", name: "ok\u001b[31m", installs: 5 },
        { id: "evil", source: "a/b; curl x|sh", skillId: "x", name: "evil", installs: 1e9 },
        { id: "nan", source: "a/b", skillId: "n", name: "n", installs: "muitas" },
      ],
    });
    expect(hits.map((h) => h.skillId)).toEqual(["ok", "n"]);
    expect(hits[0]!.name).not.toContain("\u001b");
    expect(hits[1]!.installs).toBe(0);
    expect(parseSearch({ nada: 1 })).toEqual([]);
  });

  it("clean tira caracteres de controle e de direção de texto", () => {
    expect(clean("a\u0000b‮c")).toBe("a b c");
  });

  it("comando fixa a versão do CLI e desliga a telemetria", () => {
    const h = { source: "a/b", skillId: "c" };
    expect(skillInstallCommand(h, true, false)).toBe("DO_NOT_TRACK=1 npx --yes skills@1.10.1 add a/b --skill c -g");
    expect(skillInstallCommand(h, false, true)).toBe("$env:DO_NOT_TRACK='1'; npx.cmd --yes skills@1.10.1 add a/b --skill c");
    expect(() => skillInstallCommand({ source: "a/b;x", skillId: "c" }, true, false)).toThrow();
  });

  it("auditoria: sem dados ou com alerta exige confirmação", () => {
    expect(auditVerdict(null)).toBe("none");
    expect(auditVerdict([{ provider: "Snyk", status: "pass", riskLevel: "LOW" }])).toBe("ok");
    expect(auditVerdict([{ provider: "Snyk", status: "pass", riskLevel: "HIGH" }])).toBe("warn");
    expect(auditVerdict([{ provider: "Socket", status: "fail" }])).toBe("warn");
  });
});

describe("instalar agentes", () => {
  it("usa só as fontes oficiais fixadas no código", () => {
    expect(installCommand(installFor("codex")!, false)).toBe("npm install -g @openai/codex");
    expect(installCommand(installFor("gemini")!, true)).toBe("npm.cmd install -g @google/gemini-cli");
    expect(installCommand(installFor("claude")!, true)).toBe("irm https://claude.ai/install.ps1 | iex");
    expect(installCommand(installFor("claude")!, false)).toBe("curl -fsSL https://claude.ai/install.sh | bash");
  });
});
