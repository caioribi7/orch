/**
 * Instalar agentes pelo ORCH.
 *
 * Regras de segurança (ver docs/SEGURANCA-INSTALACAO.md):
 * - O catálogo fica AQUI, no código. Nada é baixado de um catálogo remoto que alguém pudesse trocar.
 * - Só fontes oficiais: o pacote npm publicado pela própria empresa (nome exato, sem margem para
 *   typosquatting) ou o instalador oficial servido por HTTPS no domínio da empresa.
 * - O comando aparece inteiro antes de rodar e roda num terminal VISÍVEL do canvas: você vê a
 *   saída, responde perguntas e pode cancelar com Ctrl+C. O ORCH nunca pede administrador/sudo.
 * - Preço: o que cada CLI exige para usar (verificado em 08/12/2026, nas páginas oficiais).
 *   Pode mudar; o link "Site oficial" leva à página da empresa.
 */

/** free = dá para usar sem pagar; freePlan = tem plano gratuito com limite; paid = exige assinatura ou créditos. */
export type Pricing = "free" | "freePlan" | "paid";

export interface AgentInstall {
  /** id do preset em presets.ts */
  id: string;
  pricing: Pricing;
  /** Página oficial (docs de instalação). */
  site: string;
  /** Pacote npm oficial (instala com `npm install -g`). */
  npm?: string;
  /** Instalador oficial por script, quando a empresa recomenda ele no lugar do npm. */
  script?: { windows: string; unix: string };
  /** Versão mínima do Node.js, quando a empresa documenta. */
  nodeMin?: number;
}

export const AGENT_INSTALLS: AgentInstall[] = [
  {
    id: "claude",
    pricing: "paid",
    site: "https://code.claude.com/docs/en/setup",
    // A Anthropic recomenda o instalador nativo (o pacote npm está obsoleto). Ele se atualiza sozinho.
    script: {
      windows: "irm https://claude.ai/install.ps1 | iex",
      unix: "curl -fsSL https://claude.ai/install.sh | bash",
    },
  },
  { id: "codex", pricing: "paid", site: "https://developers.openai.com/codex/cli", npm: "@openai/codex" },
  { id: "opencode", pricing: "free", site: "https://opencode.ai", npm: "opencode-ai" },
  { id: "gemini", pricing: "free", site: "https://github.com/google-gemini/gemini-cli", npm: "@google/gemini-cli", nodeMin: 20 },
  { id: "copilot", pricing: "freePlan", site: "https://docs.github.com/copilot/how-tos/copilot-cli", npm: "@github/copilot", nodeMin: 22 },
];

export const NODE_DOWNLOAD = "https://nodejs.org/en/download";

export const installFor = (presetId: string) => AGENT_INSTALLS.find((a) => a.id === presetId);

export const isWindowsHost = () => typeof navigator !== "undefined" && /Windows/i.test(navigator.userAgent);

/** Precisa do npm para instalar? */
export const needsNpm = (a: AgentInstall) => !a.script && !!a.npm;

/**
 * Comando de instalação para este sistema. No Windows usa `npm.cmd`, porque o `npm.ps1` é
 * bloqueado quando a política de execução do PowerShell está restrita (o padrão em muitas máquinas).
 */
export function installCommand(a: AgentInstall, windows = isWindowsHost()): string {
  if (a.script) return windows ? a.script.windows : a.script.unix;
  return `${windows ? "npm.cmd" : "npm"} install -g ${a.npm}`;
}

/** Abre um link oficial no navegador do sistema. */
export const openOfficial = (url: string) =>
  void import("@tauri-apps/plugin-opener").then((m) => m.openUrl(url)).catch(() => window.open(url, "_blank", "noopener"));
