/**
 * Monta o processo de um terminal a partir da configuração. Lógica pura (testada em
 * terminals.test.ts): nada aqui chama o sistema.
 *
 *   Local   → shell do usuário (PowerShell / $SHELL)
 *   WSL     → wsl.exe -d <distro> --cd <dir>
 *   SSH     → ssh -t <host>
 *   Docker  → docker exec -it <contêiner> <shell>
 *   + tmux  → a mesma coisa, mas dentro de `tmux new-session -A -s orch-<id>` (reconecta se existir)
 */
import type { TerminalConfig } from "@/core/model";
import { executableOf } from "./presets";

export interface LaunchContext {
  id: string;
  shell: string;
  isWindows: boolean;
  /** Diretório efetivo (do terminal ou do workspace). */
  cwd: string;
  /** Arquivo com as instruções do papel (caminho do sistema local), se houver. */
  roleFile?: string;
}

export interface Launch {
  program: string;
  args: string[];
  cwd: string;
  /** Comando a digitar depois que o shell responder ("" = nada). */
  typeCommand: string;
  /** Aviso para mostrar no terminal (ex.: tmux indisponível). */
  notice?: string;
}

export const posixQuote = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`;
export const pwshQuote = (s: string) => `'${s.replace(/'/g, "''")}'`;
export const isPwsh = (shell: string) => /pwsh|powershell/i.test(shell);

/** C:\Users\x → /mnt/c/Users/x (para usar arquivos do Windows dentro do WSL). */
export function toWslPath(p: string): string {
  const m = /^([a-zA-Z]):[\\/](.*)$/.exec(p);
  if (!m) return p.replace(/\\/g, "/");
  return `/mnt/${m[1]!.toLowerCase()}/${m[2]!.replace(/\\/g, "/")}`;
}

export const tmuxName = (id: string) => `orch-${id.replace(/[^\w-]/g, "").slice(0, 12)}`;

/**
 * Comando do agente com as instruções do papel injetadas, quando o CLI aceita.
 * Hoje: Claude Code (`--append-system-prompt`). Os outros recebem só ORCH_ROLE/ORCH_ROLE_FILE.
 */
export function withRole(cfg: TerminalConfig, ctx: LaunchContext, posix: boolean): string {
  const cmd = cfg.command.trim();
  if (!cmd || !ctx.roleFile || executableOf(cmd) !== "claude") return cmd;
  if (cfg.env.kind === "ssh" || cfg.env.kind === "docker") return cmd; // arquivo não existe lá
  const file = cfg.env.kind === "wsl" ? toWslPath(ctx.roleFile) : ctx.roleFile;
  return posix
    ? `${cmd} --append-system-prompt "$(cat ${posixQuote(file)})"`
    : `${cmd} --append-system-prompt (Get-Content -Raw ${pwshQuote(file)})`;
}

/**
 * Tarefa inicial (recruta do Lead): vira o prompt inicial do CLI quando ele aceita um.
 * Claude Code e Codex recebem como argumento; Gemini CLI com `-i`. Os outros ignoram (o Lead
 * manda a tarefa depois com `orch send`).
 */
export function withTask(cmd: string, task: string | undefined, posix: boolean): string {
  const text = task?.trim();
  if (!cmd || !text) return cmd;
  const q = posix ? posixQuote(text) : pwshQuote(text);
  const exe = executableOf(cmd);
  if (exe === "claude" || exe === "codex") return `${cmd} ${q}`;
  if (exe === "gemini") return `${cmd} -i ${q}`;
  return cmd;
}

export function buildLaunch(cfg: TerminalConfig, ctx: LaunchContext): Launch {
  const t = cfg.env.target.trim();
  const kind = cfg.env.kind;
  const localPosix = !(ctx.isWindows && isPwsh(ctx.shell)) && !/cmd\.exe$/i.test(ctx.shell);
  // Comandos digitados em WSL/SSH/Docker rodam num shell POSIX.
  const posix = kind === "local" ? localPosix : true;
  const agent = withTask(withRole(cfg, ctx, posix), cfg.task, posix);
  const tmuxOk = cfg.persist && !(kind === "local" && ctx.isWindows);
  const notice = cfg.persist && !tmuxOk ? "tmuxWindows" : undefined;

  const name = tmuxName(ctx.id);
  const inner = agent ? `${agent}; exec "\${SHELL:-sh}" -l` : "";
  const tmuxArgs = ["new-session", "-A", "-s", name, ...(inner ? [inner] : [])];

  let program = ctx.shell;
  let args: string[] = isPwsh(ctx.shell) ? ["-NoLogo"] : [];
  let cwd = kind === "local" || kind === "wsl" ? ctx.cwd : "";

  switch (kind) {
    case "local":
      if (tmuxOk) {
        program = "tmux";
        args = tmuxArgs;
      }
      break;
    case "wsl":
      program = "wsl.exe";
      args = [...(t ? ["-d", t] : []), ...(ctx.cwd ? ["--cd", ctx.cwd] : []), ...(tmuxOk ? ["--", "tmux", ...tmuxArgs] : [])];
      cwd = "";
      break;
    case "ssh":
      program = "ssh";
      args = ["-t", t, ...(tmuxOk ? [`tmux new-session -A -s ${name}${inner ? ` ${posixQuote(inner)}` : ""}`] : [])];
      break;
    case "docker":
      program = "docker";
      args = [
        "exec",
        "-it",
        ...(ctx.cwd ? ["-w", ctx.cwd] : []),
        t,
        ...(tmuxOk ? ["tmux", ...tmuxArgs] : ["sh", "-c", "command -v bash >/dev/null && exec bash -l || exec sh -l"]),
      ];
      break;
  }
  return { program, args, cwd, typeCommand: tmuxOk ? "" : agent, notice };
}

/** Processo que encerra a sessão tmux de um terminal apagado (no mesmo ambiente). */
export function buildTmuxKill(cfg: TerminalConfig, id: string): { program: string; args: string[] } | null {
  if (!cfg.persist) return null;
  const name = tmuxName(id);
  const t = cfg.env.target.trim();
  switch (cfg.env.kind) {
    case "local":
      return { program: "tmux", args: ["kill-session", "-t", name] };
    case "wsl":
      return { program: "wsl.exe", args: [...(t ? ["-d", t] : []), "--", "tmux", "kill-session", "-t", name] };
    case "ssh":
      return { program: "ssh", args: [t, `tmux kill-session -t ${name}`] };
    case "docker":
      return { program: "docker", args: ["exec", t, "tmux", "kill-session", "-t", name] };
  }
}

/** Texto a colar no terminal para caminhos soltos nele (já entre aspas no estilo do shell). */
export function formatDroppedPaths(paths: string[], cfg: TerminalConfig, ctx: Pick<LaunchContext, "shell" | "isWindows">): string {
  const kind = cfg.env.kind;
  const pwsh = kind === "local" && isPwsh(ctx.shell);
  return paths
    .map((p) => (kind === "wsl" ? posixQuote(toWslPath(p)) : pwsh ? pwshQuote(p) : posixQuote(p)))
    .join(" ");
}

export const DROP_DIR = "/tmp/orch-drops";
