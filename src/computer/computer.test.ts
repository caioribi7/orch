import { describe, expect, it } from "vitest";
import { commands, macCombo, sendKeysEscape, winCombo } from "./computer";
import { adbText, parseAdbDevices, parseSimctl } from "@/portal/devices";

describe("computer use: comandos por SO", () => {
  it("escapa caracteres especiais do SendKeys", () => {
    expect(sendKeysEscape("a+b(c)%")).toBe("a{+}b{(}c{)}{%}");
  });
  it("converte combinações de teclas", () => {
    expect(winCombo("ctrl+shift+s")).toBe("^+s");
    expect(winCombo("alt+f4")).toBe("%{F4}");
    expect(winCombo("enter")).toBe("{ENTER}");
    expect(macCombo("cmd+s")).toBe('tell application "System Events" to keystroke "s" using {command down}');
    expect(macCombo("enter")).toBe('tell application "System Events" to key code 36');
  });
  it("passa argumentos separados, sem shell", () => {
    expect(commands.click("linux", 10.4, 20, true)).toEqual({ program: "xdotool", args: ["mousemove", "10", "20", "click", "--repeat", "2", "1"] });
    expect(commands.type("linux", "-rf; x")).toEqual({ program: "xdotool", args: ["type", "--delay", "15", "--", "-rf; x"] });
    expect(commands.snapshot("mac", "/tmp/a.png")).toEqual({ program: "screencapture", args: ["-x", "/tmp/a.png"] });
    const ps = commands.type("windows", "it's");
    expect(ps.program).toBe("powershell");
    expect(ps.args.at(-1)).toContain("'it''s'");
  });
});

describe("dispositivos", () => {
  it("lê adb devices -l", () => {
    const out = "List of devices attached\nemulator-5554          device product:sdk model:Pixel_7 device:x\nR58M offline\n\n";
    expect(parseAdbDevices(out)).toEqual([{ id: "emulator-5554", kind: "android", name: "Pixel 7" }]);
  });
  it("lê simctl", () => {
    const out = "== Devices ==\n-- iOS 17.0 --\n    iPhone 15 (0F8E2C1A-1234-4567-89AB-0123456789AB) (Booted)\n";
    expect(parseSimctl(out)).toEqual([{ id: "0F8E2C1A-1234-4567-89AB-0123456789AB", kind: "ios", name: "iPhone 15" }]);
  });
  it("escapa texto do adb input", () => {
    expect(adbText("a b&c")).toBe("a%sb\\&c");
  });
});

describe("chat: opções e arquivos nas respostas", async () => {
  const { choicesIn, filesIn } = await import("@/features/pure");
  it("acha alternativas numeradas depois de uma pergunta", () => {
    expect(choicesIn("Qual caminho?\n\n1. Refatorar\n2) Reescrever\n3. Deixar")).toEqual(["Refatorar", "Reescrever", "Deixar"]);
    expect(choicesIn("Feito.\n1. a\n2. b")).toEqual([]);
    expect(choicesIn("Pergunta?\n1. só uma")).toEqual([]);
  });
  it("acha caminhos citados", () => {
    expect(filesIn("Editei `src/app/App.tsx` e ./README.md, veja https://x.io/a.js")).toEqual(["src/app/App.tsx", "./README.md"]);
  });
});
