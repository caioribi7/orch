/**
 * Modelo de dados do ORCH.
 *
 * Tudo aqui é serializado em JSON legível em ~/.orch/. Por isso:
 * - só tipos simples (string, number, boolean, arrays, objetos);
 * - todo arquivo tem um campo `version` para migrações futuras (ver core/migrations.ts).
 */

export type Id = string;

export type NodeKind =
  | "terminal"
  | "note"
  | "text"
  | "drawing"
  | "fileTree"
  | "portal"
  | "file"
  | "group";

/** Um elemento no canvas. Coordenadas em "unidades de mundo" (px com zoom = 1). */
export interface CanvasNode {
  id: Id;
  kind: NodeKind;
  x: number;
  y: number;
  w: number;
  h: number;
  title: string;
  /** Cor de destaque opcional (hex). Sem cor = usa a cor padrão do tipo. */
  color?: string;
  locked?: boolean;
  /** Só para kind = "terminal": como abrir o processo. Ausente = mostra o Quick Start. */
  term?: TerminalConfig;
  /** kind = "note": o texto mora num arquivo .md (ver notes/noteStore.ts). */
  note?: NoteConfig;
  /** kind = "text": bloco de texto livre (o texto fica no próprio canvas). */
  text?: TextConfig;
  /** kind = "file" (mídia) e "fileTree" (pasta): caminho no disco. */
  file?: { path: string };
  /** kind = "group": ids dos membros. A moldura se ajusta sozinha em volta deles. */
  group?: { members: Id[] };
}

export interface NoteConfig {
  /** Caminho absoluto de um .md/.txt externo. Ausente = ~/.orch/workspaces/<ws>/notes/<id>.md */
  path?: string;
  /** Conteúdo travado: dá para ler, não para editar (agentes também só leem). */
  readOnly?: boolean;
  /** Título fixo (renomeado à mão). Sem isso, o título segue a 1ª linha da nota. */
  fixedTitle?: boolean;
  mode?: "raw" | "view";
  fontFamily?: string;
  fontSize?: number;
  /** Conteúdo inicial de uma cópia (duplicar/colar), gravado no arquivo no primeiro carregamento. */
  seedText?: string;
  /** Cópia de outra nota: o texto inicial vem do arquivo dela (lido no primeiro carregamento). */
  copyFrom?: { wsId?: Id; id: Id; path?: string };
}

export interface TextConfig {
  content: string;
  size: number;
  color?: string;
  align?: "left" | "center" | "right";
  bold?: boolean;
}

/** Onde o processo roda. `target` = distro (WSL), host (SSH) ou contêiner (Docker). */
export type EnvKind = "local" | "wsl" | "ssh" | "docker";

export interface TerminalConfig {
  /** id do preset (shell, claude, codex…) — ver terminals/presets.ts */
  preset: string;
  /** Comando digitado no shell depois que ele abre ("" = só o shell). */
  command: string;
  /** Diretório; vazio = diretório do workspace. */
  cwd: string;
  env: { kind: EnvKind; target: string };
  roleId?: string;
  fontSize: number;
  /** Id do esquema de cores; ausente ou "system" = par claro/escuro das preferências. */
  theme?: string;
  fontFamily?: string;
  /** Espaço interno em px. */
  padding?: number;
  /** Linhas guardadas para rolar (é o "limite de memória" do terminal). */
  scrollback?: number;
  /** Sessão persistente via tmux: reabrir o app reconecta na mesma sessão. */
  persist?: boolean;
  /** Esconde o conteúdo atrás de um desfoque (header continua visível). */
  blur?: boolean;
}

/** Papel de um agente (Lead, Revisor…). Os papéis prontos vêm do código; estes são os do usuário. */
export interface Role {
  id: Id;
  name: string;
  color: string;
  instructions: string;
}

/** Parte do canvas que entra no desfazer/refazer. */
export interface CanvasDoc {
  nodes: Record<Id, CanvasNode>;
  /** Ordem de empilhamento: o último fica por cima. */
  order: Id[];
}

/** Câmera: tela = mundo * zoom + (x, y). Não entra no desfazer. */
export interface Camera {
  x: number;
  y: number;
  zoom: number;
}

export type CanvasBackground = "grid" | "plain" | "transparent";

export interface Hub {
  id: Id;
  name: string;
  icon: string;
  color: string;
}

export interface Workspace {
  id: Id;
  hubId: Id;
  name: string;
  /** Nome de ícone Lucide (ver design/icons.ts) ou um emoji. */
  icon: string;
  color: string;
  /** Diretório de trabalho do projeto (usado pelos terminais no passo 2). */
  dir: string;
  /** Instruções para os agentes deste workspace (viram CLAUDE.md/AGENTS.md no passo 2). */
  agentInstructions: string;
  background: CanvasBackground;
  /** Mantém CLAUDE.md e AGENTS.md do diretório em dia com `agentInstructions`. */
  syncInstructions?: boolean;
}

export type ThemePref = "dark" | "light" | "system";
export type Locale = "pt-BR" | "en";

export interface UiPrefs {
  theme: ThemePref;
  locale: Locale;
  sidebarCollapsed: boolean;
  minimapVisible: boolean;
  /** Par de esquemas de terminal usado em "Sistema". */
  termDark: string;
  termLight: string;
  keepAwake: boolean;
  notifications: boolean;
}

/** Arquivo ~/.orch/state.json */
export interface AppStateFile {
  version: 1;
  hubs: Hub[];
  workspaces: Workspace[];
  activeHubId: Id;
  activeWorkspaceId: Id | null;
  ui: UiPrefs;
  /** Papéis criados pelo usuário (os prontos ficam em terminals/roles.ts). */
  roles: Role[];
}

/** Arquivo ~/.orch/workspaces/<id>/canvas.json */
export interface CanvasFile {
  version: 1;
  doc: CanvasDoc;
  camera: Camera;
}

export const GRID = 20;

export const DEFAULT_NODE_SIZE: Record<NodeKind, { w: number; h: number }> = {
  terminal: { w: 640, h: 400 },
  note: { w: 360, h: 320 },
  text: { w: 280, h: 80 },
  drawing: { w: 320, h: 240 },
  fileTree: { w: 320, h: 480 },
  portal: { w: 800, h: 560 },
  file: { w: 320, h: 240 },
  group: { w: 600, h: 400 },
};

export const MIN_NODE_SIZE = { w: 120, h: 60 };

export function newId(): Id {
  return crypto.randomUUID();
}
