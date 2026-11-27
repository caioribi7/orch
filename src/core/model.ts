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
}

export type ThemePref = "dark" | "light" | "system";
export type Locale = "pt-BR" | "en";

export interface UiPrefs {
  theme: ThemePref;
  locale: Locale;
  sidebarCollapsed: boolean;
  minimapVisible: boolean;
}

/** Arquivo ~/.orch/state.json */
export interface AppStateFile {
  version: 1;
  hubs: Hub[];
  workspaces: Workspace[];
  activeHubId: Id;
  activeWorkspaceId: Id | null;
  ui: UiPrefs;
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
