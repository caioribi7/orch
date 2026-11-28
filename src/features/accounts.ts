/**
 * Contas por CLI. Cada conta é uma pasta de configuração separada, passada ao agente pela variável
 * que ele já entende (Claude Code: CLAUDE_CONFIG_DIR; Codex: CODEX_HOME). O login é feito no próprio
 * CLI, dentro dessa pasta: o ORCH nunca vê nem guarda senha ou chave.
 *
 * Uso: o ORCH conta os prompts enviados por conta (janela de 5 h e de 7 dias) para os anéis.
 * É uma estimativa local; os provedores não expõem o uso real para CLIs.
 */
import type { Account, Id } from "@/core/model";
import { storageRoot } from "@/core/storage";
import { useApp } from "@/state/appStore";
import { useCanvas } from "@/state/canvasStore";
import { fileOp, join, slug } from "@/code/git";

export const ACCOUNT_ENV: Record<string, string> = { claude: "CLAUDE_CONFIG_DIR", codex: "CODEX_HOME" };
const H5 = 5 * 3600_000;
const WEEK = 7 * 24 * 3600_000;

export async function createAccount(agent: string, name: string): Promise<Id> {
  const id = crypto.randomUUID();
  const dir = join(join(await storageRoot(), "accounts"), `${agent}-${slug(name)}-${id.slice(0, 4)}`);
  await fileOp("mkdir", dir).catch(() => {});
  useApp.setState((s) => ({ accounts: [...(s.accounts ?? []), { id, agent, name, dir, usage: [] }] }));
  return id;
}

export const updateAccount = (id: Id, patch: Partial<Account>) =>
  useApp.setState((s) => ({ accounts: (s.accounts ?? []).map((a) => (a.id === id ? { ...a, ...patch } : a)) }));
export const removeAccount = (id: Id) => useApp.setState((s) => ({ accounts: (s.accounts ?? []).filter((a) => a.id !== id) }));

/** Variável de ambiente da conta para o agente (vazio = conta padrão do sistema). */
export function accountEnv(accountId?: Id): [string, string][] {
  const a = accountId && useApp.getState().accounts?.find((x) => x.id === accountId);
  const v = a && ACCOUNT_ENV[a.agent];
  return a && v ? [[v, a.dir]] : [];
}

/** Prompts nas janelas de 5 h e 7 dias, e quando a janela de 5 h "esvazia" o mais antigo. */
export function usageCounts(usage: number[] = [], now = Date.now()) {
  const h5 = usage.filter((t) => now - t < H5);
  return { h5: h5.length, week: usage.filter((t) => now - t < WEEK).length, reset5h: h5.length ? Math.min(...h5) + H5 : null };
}

/** Chamado a cada envio num terminal: soma no uso da conta dele. */
export function recordUsage(wsId: Id, termId: Id, now = Date.now()) {
  const acc = useCanvas.getState().canvases[wsId]?.doc.nodes[termId]?.term?.accountId;
  if (!acc) return;
  const a = useApp.getState().accounts?.find((x) => x.id === acc);
  if (a) updateAccount(acc, { usage: [...(a.usage ?? []).filter((t) => now - t < WEEK), now] });
}
