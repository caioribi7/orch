/**
 * Presets de terminal. O ORCH não traz agente: cada preset é só o comando do CLI que o usuário
 * já tem instalado. "Agente = shell + comando" (ver docs/passos/PASSO-2.md).
 */
import { invoke } from "@tauri-apps/api/core";
import { Bot, Code2, Gem, type LucideIcon, Sparkles, SquareTerminal, Wand2, Cpu } from "lucide-react";
import { isTauri } from "@/core/storage";

export interface Preset {
  id: string;
  /** Nome do produto (não traduzido). */
  label: string;
  command: string;
  icon: LucideIcon;
  color: string;
}

export const PRESETS: Preset[] = [
  { id: "shell", label: "Shell", command: "", icon: SquareTerminal, color: "#6B6B6B" },
  { id: "claude", label: "Claude Code", command: "claude", icon: Sparkles, color: "#8F8F8F" },
  { id: "codex", label: "Codex", command: "codex", icon: Code2, color: "#8F8F8F" },
  { id: "opencode", label: "OpenCode", command: "opencode", icon: Bot, color: "#8F8F8F" },
  { id: "gemini", label: "Gemini CLI", command: "gemini", icon: Gem, color: "#8F8F8F" },
  { id: "copilot", label: "Copilot CLI", command: "copilot", icon: Cpu, color: "#8F8F8F" },
  { id: "custom", label: "Custom", command: "", icon: Wand2, color: "#8F8F8F" },
];

export const presetById = (id: string) => PRESETS.find((p) => p.id === id) ?? PRESETS[0]!;

/** Primeira palavra do comando (o executável a procurar no PATH). */
export const executableOf = (command: string) => command.trim().split(/\s+/)[0] ?? "";

let detectCache: Promise<Record<string, string | null>> | null = null;

/** Quais CLIs dos presets estão instalados. Resultado em cache (redetectar = `force`). */
export function detectAgents(force = false): Promise<Record<string, string | null>> {
  if (!detectCache || force) {
    // "npm" junto: a instalação de agentes (install.ts) precisa saber se o Node.js existe.
    const cmds = [...PRESETS.map((p) => p.command).filter(Boolean), "npm"];
    detectCache = isTauri
      ? invoke<[string, string | null][]>("agents_detect", { commands: cmds }).then((r) => Object.fromEntries(r))
      : Promise.resolve(Object.fromEntries(cmds.map((c) => [c, null])));
  }
  return detectCache;
}

let shellCache: Promise<string> | null = null;
export function defaultShell(): Promise<string> {
  shellCache ??= isTauri ? invoke<string>("default_shell") : Promise.resolve("sh");
  return shellCache;
}
