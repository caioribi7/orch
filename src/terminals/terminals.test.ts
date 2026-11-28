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

// ---------- passo 2b ----------
import type { TerminalConfig } from "@/core/model";
import { buildLaunch, buildTmuxKill, formatDroppedPaths, posixQuote, pwshQuote, tmuxName, toWslPath, withTask } from "./launch";
import { BUILTIN_SCHEMES, isDarkColor, parseGhostty, parseItermColors, parseThemeFile } from "./themes";
import { parseRoleJson } from "./roles";

const cfg = (p: Partial<TerminalConfig> = {}): TerminalConfig => ({
  preset: "shell",
  command: "",
  cwd: "",
  env: { kind: "local", target: "" },
  fontSize: 13,
  ...p,
});
const win = { id: "abc", shell: "C:/Program Files/PowerShell/7/pwsh.exe", isWindows: true, cwd: "C:\\proj" };
const nix = { id: "abc", shell: "/bin/zsh", isWindows: false, cwd: "/home/u/proj" };

describe("launch", () => {
  it("aspas de shell", () => {
    expect(posixQuote("it's")).toBe(`'it'\\''s'`);
    expect(pwshQuote("it's")).toBe(`'it''s'`);
    expect(toWslPath("C:\\Users\\x\\a b.txt")).toBe("/mnt/c/Users/x/a b.txt");
    expect(toWslPath("/já/posix")).toBe("/já/posix");
    expect(tmuxName("a-b_c!d€e1234567890")).toBe("orch-a-b_cde12345");
  });

  it("local sem tmux: shell + comando digitado", () => {
    const l = buildLaunch(cfg({ command: "claude" }), win);
    expect(l.program).toBe(win.shell);
    expect(l.args).toEqual(["-NoLogo"]);
    expect(l.cwd).toBe("C:\\proj");
    expect(l.typeCommand).toBe("claude");
    expect(l.notice).toBeUndefined();
  });

  it("tmux no Windows nativo vira aviso", () => {
    const l = buildLaunch(cfg({ command: "claude", persist: true }), win);
    expect(l.notice).toBe("tmuxWindows");
    expect(l.typeCommand).toBe("claude");
    expect(buildTmuxKill(cfg({ persist: false }), "abc")).toBeNull();
  });

  it("tmux local (Linux/macOS) com reconexão", () => {
    const l = buildLaunch(cfg({ command: "codex", persist: true }), nix);
    expect(l.program).toBe("tmux");
    expect(l.args.slice(0, 4)).toEqual(["new-session", "-A", "-s", "orch-abc"]);
    expect(l.args[4]).toContain("codex; exec");
    expect(l.typeCommand).toBe("");
    expect(buildTmuxKill(cfg({ persist: true }), "abc")).toEqual({ program: "tmux", args: ["kill-session", "-t", "orch-abc"] });
  });

  it("WSL, SSH e Docker", () => {
    const w = buildLaunch(cfg({ env: { kind: "wsl", target: "Ubuntu" }, persist: true }), win);
    expect(w.program).toBe("wsl.exe");
    expect(w.args).toEqual(["-d", "Ubuntu", "--cd", "C:\\proj", "--", "tmux", "new-session", "-A", "-s", "orch-abc"]);
    expect(w.cwd).toBe("");

    const s = buildLaunch(cfg({ env: { kind: "ssh", target: "dev@box" }, command: "claude", persist: true }), win);
    expect(s.program).toBe("ssh");
    expect(s.args[0]).toBe("-t");
    expect(s.args[2]).toMatch(/^tmux new-session -A -s orch-abc '/);
    expect(buildTmuxKill(cfg({ env: { kind: "ssh", target: "dev@box" }, persist: true }), "abc")?.args).toEqual(["dev@box", "tmux kill-session -t orch-abc"]);

    const d = buildLaunch(cfg({ env: { kind: "docker", target: "app" }, command: "claude" }), win);
    expect(d.args.slice(0, 5)).toEqual(["exec", "-it", "-w", "C:\\proj", "app"]);
    expect(d.typeCommand).toBe("claude");
  });

  it("papel injetado só no Claude e só onde o arquivo existe", () => {
    const role = { roleFile: "C:/Users/u/.orch/roles/lead.md" };
    expect(buildLaunch(cfg({ command: "claude" }), { ...win, ...role }).typeCommand).toBe(
      `claude --append-system-prompt (Get-Content -Raw 'C:/Users/u/.orch/roles/lead.md')`,
    );
    expect(buildLaunch(cfg({ command: "claude", env: { kind: "wsl", target: "" } }), { ...win, ...role }).typeCommand).toBe(
      `claude --append-system-prompt "$(cat '/mnt/c/Users/u/.orch/roles/lead.md')"`,
    );
    expect(buildLaunch(cfg({ command: "claude", env: { kind: "ssh", target: "h" } }), { ...win, ...role }).typeCommand).toBe("claude");
    expect(buildLaunch(cfg({ command: "codex" }), { ...win, ...role }).typeCommand).toBe("codex");
  });

  it("caminhos soltos no terminal", () => {
    expect(formatDroppedPaths(["C:\\a b.txt", "C:\\c.png"], cfg(), win)).toBe(String.raw`'C:\a b.txt' 'C:\c.png'`);
    expect(formatDroppedPaths(["C:\\a.txt"], cfg({ env: { kind: "wsl", target: "" } }), win)).toBe(`'/mnt/c/a.txt'`);
    expect(formatDroppedPaths(["/tmp/it's"], cfg(), nix)).toBe(String.raw`'/tmp/it'\''s'`);
  });
});

describe("temas", () => {
  it("30+ temas prontos, ids únicos, ANSI completo", () => {
    expect(BUILTIN_SCHEMES.length).toBeGreaterThanOrEqual(30);
    expect(new Set(BUILTIN_SCHEMES.map((s) => s.id)).size).toBe(BUILTIN_SCHEMES.length);
    for (const s of BUILTIN_SCHEMES) {
      expect(s.theme.background).toMatch(/^#[0-9a-f]{6}$/i);
      expect(s.theme.brightWhite).toBeTruthy();
      expect(isDarkColor(s.theme.background!)).toBe(s.dark);
    }
  });

  it("importa Ghostty", () => {
    const t = parseGhostty("Meu", "# x\nbackground = 101010\nforeground = #eeeeee\npalette = 1=#ff0000\npalette = 15=#ffffff\n");
    expect(t?.id).toBe("imp-meu");
    expect(t?.dark).toBe(true);
    expect(t?.theme.red).toBe("#ff0000");
    expect(t?.theme.brightWhite).toBe("#ffffff");
    expect(parseGhostty("x", "font-size = 12")).toBeNull();
  });

  it("importa iTerm2", () => {
    const comp = (r: number, g: number, b: number) =>
      `<dict><key>Blue Component</key><real>${b}</real><key>Green Component</key><real>${g}</real><key>Red Component</key><real>${r}</real></dict>`;
    const xml = `<?xml version="1.0"?><plist version="1.0"><dict>
      <key>Ansi 1 Color</key>${comp(1, 0, 0)}
      <key>Background Color</key>${comp(1, 1, 1)}
      <key>Foreground Color</key>${comp(0, 0, 0)}
    </dict></plist>`;
    const t = parseItermColors("Claro", xml);
    expect(t?.theme.background).toBe("#ffffff");
    expect(t?.theme.red).toBe("#ff0000");
    expect(t?.dark).toBe(false);
    expect(parseThemeFile("Claro.itermcolors", xml)?.name).toBe("Claro");
  });
});

describe("role.json", () => {
  it("valida e normaliza", () => {
    expect(parseRoleJson(`{"name":" QA ","instructions":"teste","color":"#112233"}`)).toEqual({ name: "QA", color: "#112233", instructions: "teste" });
    expect(parseRoleJson(`{"name":"x","instructions":"y","color":"red"}`)?.color).toBe("#3DDC97");
    expect(parseRoleJson(`{"name":"x"}`)).toBeNull();
    expect(parseRoleJson("não é json")).toBeNull();
  });
});

describe("tarefa inicial do recruta", () => {
  it("vira prompt inicial em Claude/Codex/Gemini e é ignorada nos outros", () => {
    expect(withTask("claude", "faça X", true)).toBe("claude 'faça X'");
    expect(withTask("codex", "it's", false)).toBe("codex 'it''s'");
    expect(withTask("gemini", "oi", true)).toBe("gemini -i 'oi'");
    expect(withTask("opencode", "oi", true)).toBe("opencode");
    expect(withTask("claude", "  ", true)).toBe("claude");
  });
});

