/**
 * Papéis (roles). Cinco vêm prontos (texto no i18n); o usuário pode criar outros (state.json).
 * Ao abrir um terminal com papel, as instruções vão para ~/.orch/roles/<id>.md e o processo
 * recebe ORCH_ROLE e ORCH_ROLE_FILE. A injeção direta em cada CLI chega no passo 2b.
 */
import i18n from "@/core/i18n";
import type { Role, TerminalConfig } from "@/core/model";
import { useApp } from "@/state/appStore";

export const BUILTIN_ROLES = [
  { id: "lead", color: "#2F6BFF" },
  { id: "builder", color: "#8F8F8F" },
  { id: "reviewer", color: "#FF9F0A" },
  { id: "tester", color: "#2BD576" },
  { id: "docs", color: "#FF2D87" },
] as const;

export function builtinRole(id: string): Role | null {
  const b = BUILTIN_ROLES.find((r) => r.id === id);
  if (!b) return null;
  return {
    id: b.id,
    color: b.color,
    name: i18n.t(`roles.builtin.${b.id}.name`),
    instructions: i18n.t(`roles.builtin.${b.id}.instructions`),
  };
}

export function allRoles(custom: Role[]): Role[] {
  return [...BUILTIN_ROLES.map((r) => builtinRole(r.id)!), ...custom];
}

export function findRole(id: string | undefined): Role | null {
  if (!id) return null;
  return builtinRole(id) ?? useApp.getState().roles.find((r) => r.id === id) ?? null;
}

export const isBuiltinRole = (id: string) => BUILTIN_ROLES.some((r) => r.id === id);

/** Valida um role.json lido do projeto. */
export function parseRoleJson(text: string): Omit<Role, "id"> | null {
  try {
    const o = JSON.parse(text) as Record<string, unknown>;
    if (typeof o.name !== "string" || !o.name.trim() || typeof o.instructions !== "string") return null;
    const color = typeof o.color === "string" && /^#[0-9a-f]{6}$/i.test(o.color) ? o.color : "#3DDC97";
    return { name: o.name.trim().slice(0, 60), color, instructions: o.instructions };
  } catch {
    return null;
  }
}

/** Agente preferido do papel (id do preset), se houver. */
export function roleAgent(id: string | undefined): string | undefined {
  if (!id) return undefined;
  if (isBuiltinRole(id)) return useApp.getState().ui.roleAgents?.[id];
  return useApp.getState().roles.find((r) => r.id === id)?.agent;
}

export function setRoleAgent(id: string, agent: string | undefined) {
  const app = useApp.getState();
  if (isBuiltinRole(id)) {
    const roleAgents = { ...app.ui.roleAgents };
    if (agent) roleAgents[id] = agent;
    else delete roleAgents[id];
    app.setUi({ roleAgents });
    return;
  }
  const r = app.roles.find((x) => x.id === id);
  if (r) app.saveRole({ ...r, agent });
}

/** Texto para o agente (inglês, como a skill): o que o Lead pode fazer pelo CLI. */
export const LEAD_TEXT = `## You are the Lead of this team (ORCH)
You manage other agents on the ORCH canvas with the \`orch\` CLI:
- \`orch recruit <role> [--agent claude|codex|gemini|opencode] [--name N] [--task "..."]\` creates a new agent wired to you and to your notes.
- \`orch role <agent> <role> [--prompt "..."]\` reassigns a role (the agent restarts, keeping place and cables).
- \`orch dismiss <agent>\` removes a recruit you created. \`orch roles\` lists, creates and edits roles.
- \`orch squad create <name> <agents...>\` groups agents; \`orch arrange\` lines up your team.
- \`orch log "<progress or decision>"\` keeps the team diary up to date.
Split the work, give each recruit one clear task, and check on them with \`orch ask\`.
`;

/** Instruções completas de um terminal: papel + prompt próprio + anexo do Lead ("" = nada). */
export function roleText(role: Role | null, cfg: Pick<TerminalConfig, "prompt" | "lead">): string {
  const parts: string[] = [];
  if (role) parts.push(`# ${role.name}\n\n${role.instructions.trim()}`);
  if (cfg.prompt?.trim()) parts.push(cfg.prompt.trim());
  if (cfg.lead) parts.push(LEAD_TEXT.trim());
  return parts.length ? `${parts.join("\n\n")}\n` : "";
}
