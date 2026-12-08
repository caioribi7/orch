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
  | "group"
  | "binder"
  | "squad";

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
  /** kind = "drawing": forma, seta ou traço (SVG). */
  draw?: DrawConfig;
  /** kind = "binder": notas em abas. As páginas ficam em `nodes`, mas fora de `order`. */
  binder?: BinderConfig;
  /** kind = "squad": terminais agrupados como chat. Os membros ficam em `nodes`, fora de `order`. */
  squad?: SquadConfig;
  /** kind = "portal": endereço e tamanho da tela. */
  portal?: PortalConfig;
  /** kind = "fileTree": modo e abas do editor (o caminho raiz fica em `file.path`). */
  tree?: TreeConfig;
}

export type TreeMode = "list" | "grid" | "diff" | "graph" | "editor";

export interface TreeConfig {
  mode: TreeMode;
  /** Arquivos abertos no editor (abas) e o ativo. */
  tabs?: string[];
  active?: string;
  reverse?: boolean;
  /** Arquivos/pastas fixados no topo. */
  pinned?: string[];
}

export interface SquadConfig {
  /** Terminais membros, na ordem da lista. */
  members: Id[];
  active?: Id;
  /** Largura da lista lateral (px); abaixo de ~120 vira coluna de avatares. */
  listWidth?: number;
  /** Nome de ícone Lucide ou emoji. */
  icon?: string;
}

export type ShapeKind =
  | "rect"
  | "ellipse"
  | "diamond"
  | "triangle"
  | "hexagon"
  | "star"
  | "cloud"
  | "blockArrow"
  | "line"
  | "arrow"
  | "pen";

export interface DrawConfig {
  shape: ShapeKind;
  /** Cor do traço (hex ou var CSS). */
  stroke: string;
  /** Espessura do traço em px de mundo. */
  width: number;
  /** Preenchimento: nenhum, suave (cor do traço translúcida) ou sólido. */
  fill?: "none" | "soft" | "solid";
  /** Raio de canto do retângulo (px). */
  radius?: number;
  /**
   * pen: [x, y, pressão, x, y, pressão…] e line/arrow: [x1, y1, x2, y2], tudo normalizado (0..1)
   * pela caixa do nó — redimensionar estica o desenho.
   */
  points?: number[];
  /** Seta: ponta também no começo. */
  twoWay?: boolean;
}

export interface BinderConfig {
  /** Notas (ids de nós kind = "note"), na ordem das abas. */
  pages: Id[];
  active?: Id;
  /** Cor das abas: aleatória por página (padrão) ou a mesma do binder. */
  colors?: "random" | "uniform";
}

/** "Usar como padrão para novos …": o que um novo nó do tipo herda. */
export interface NodeDefaults {
  w?: number;
  h?: number;
  color?: string;
  note?: Pick<NoteConfig, "fontFamily" | "fontSize">;
  text?: Partial<Omit<TextConfig, "content">>;
  draw?: Partial<Omit<DrawConfig, "points">>;
  term?: Partial<Pick<TerminalConfig, "theme" | "fontSize" | "fontFamily">>;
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
  /** Diário do workspace: `orch log` anexa aqui (uma por workspace). */
  diary?: boolean;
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
  /** Modo gerente: pode recrutar, dispensar e organizar o time pelo CLI. */
  lead?: boolean;
  /** Recruta: id do Lead que o criou (o Lead só dispensa os próprios recrutas). */
  recruitedBy?: Id;
  /** Conta do CLI (pasta de configuração própria). */
  accountId?: Id;
  /** Instruções extras deste terminal, somadas às do papel. */
  prompt?: string;
  /** Tarefa inicial (vira o prompt inicial do CLI quando ele aceita). Usada só no 1º início. */
  task?: string;
}

/** Papel de um agente (Lead, Revisor…). Os papéis prontos vêm do código; estes são os do usuário. */
export interface Role {
  id: Id;
  name: string;
  color: string;
  instructions: string;
  /** Agente preferido para este papel (id do preset). Times mistos: cada papel no seu CLI. */
  agent?: string;
}

/** Ligação entre nós de workspaces diferentes (os cabos normais ficam no canvas). */
export interface CrossLink {
  id: Id;
  a: { ws: Id; node: Id };
  b: { ws: Id; node: Id };
}

/** Parte do canvas que entra no desfazer/refazer. */
export interface CanvasDoc {
  nodes: Record<Id, CanvasNode>;
  /** Ordem de empilhamento: o último fica por cima. */
  order: Id[];
  /** Cabos entre nós (passo 4). */
  edges?: Record<Id, Edge>;
  /** Cable ties: pontos por onde várias cordas passam juntas. */
  ties?: Record<Id, CableTie>;
}

/** Cabo ligando dois nós. Agentes só alcançam o que está ligado a eles. */
export interface Edge {
  id: Id;
  a: Id;
  b: Id;
}

export interface CableTie {
  id: Id;
  x: number;
  y: number;
  edges: Id[];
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
  /** Branch Room: este workspace é uma cópia isolada (worktree/clone) de outro. */
  room?: RoomInfo;
  /** Comando do IDE para "Abrir no editor" (ex.: code, cursor, zed). */
  ide?: string;
  /** Hooks das rooms criadas a partir deste workspace (rodam num terminal da room). */
  hooks?: { setup?: string; run?: string; teardown?: string };
}

export interface RoomInfo {
  parent: Id;
  branch: string;
  /** Branch de onde saiu (para o Land). */
  base: string;
  kind: "worktree" | "copy";
  status?: "working" | "blocked" | "review" | "done";
  /** URL do PR/MR aberto no Land. */
  pr?: string;
}

/** Prompt salvo (digitar $ no Composer). Sem `wsId` = global. */
export interface SavedPrompt {
  id: Id;
  name: string;
  text: string;
  wsId?: Id;
}

/** Rotina: manda prompts a um terminal a cada N minutos. Passos separados por && rodam em sequência. */
export interface Routine {
  id: Id;
  wsId: Id;
  node: Id;
  name: string;
  prompt: string;
  everyMin: number;
  paused?: boolean;
  lastRun?: number;
  history?: { at: number; ok: boolean; note?: string }[];
}

export type ThemePref = "dark" | "light" | "system";
export type Locale = "pt-BR" | "en";

export interface UiPrefs {
  theme: ThemePref;
  /** Cor de accent da interface Mono: preset (white, red, blue, pink, green) ou "#rrggbb". Padrão: white. */
  accent?: string;
  locale: Locale;
  sidebarCollapsed: boolean;
  minimapVisible: boolean;
  /** Par de esquemas de terminal usado em "Sistema". */
  termDark: string;
  termLight: string;
  keepAwake: boolean;
  notifications: boolean;
  /** Padrões de novo elemento por tipo de nó. */
  nodeDefaults?: Partial<Record<NodeKind, NodeDefaults>>;
  /** Estilo dos cabos: corda com física (padrão) ou circuito. */
  cableStyle?: "rope" | "circuit";
  /** Instalar a skill `orch` nos agentes ao ligar um terminal (padrão: sim). */
  installSkills?: boolean;
  /** Agente preferido dos papéis prontos (os do usuário guardam em `Role.agent`). */
  roleAgents?: Record<string, string>;
  /** Atalhos remapeados (id → teclas). */
  shortcuts?: Record<string, string[]>;
  /** Digest: assistente com LLM local (Ollama). */
  digest?: { enabled: boolean; url: string; model: string; notifyOnFinish?: boolean };
  /** Computer Use: agentes podem operar outros apps (sempre com aprovação). Padrão: desligado. */
  computerUse?: boolean;
  /** Perguntar antes de fechar o app com agentes rodando (padrão: sim). */
  confirmClose?: boolean;
  /** Backup automático a cada hora (padrão: sim). */
  autoBackup?: boolean;
  /** Procurar atualizações ao abrir e a cada 6 h (padrão: sim). Só baixa o latest.json público. */
  checkUpdates?: boolean;
  /** Tecla que faz a roda do mouse dar zoom: qualquer (Ctrl/⌘/Alt), só Ctrl/⌘, só Alt, ou nenhuma (roda = zoom). */
  zoomModifier?: "any" | "ctrl" | "alt" | "none";
  /** Corpo dos nós: opaco (padrão) ou vidro translúcido; e o estilo da seleção. */
  nodeMaterial?: "opaque" | "glass";
  selectionStyle?: "dashed" | "solid" | "glow";
  /** Editor externo para "Abrir no editor" (ex.: code, cursor, zed). */
  editor?: string;
}

/**
 * Conta de um CLI de agente. O ORCH não guarda senha nem chave: cada conta é uma pasta de
 * configuração própria (CLAUDE_CONFIG_DIR, CODEX_HOME…) e o login é feito no próprio CLI.
 */
export interface Account {
  id: Id;
  agent: string;
  name: string;
  dir: string;
  /** Limites que o usuário quer acompanhar (prompts por 5 h e por semana). */
  limit5h?: number;
  limitWeek?: number;
  /** Horários (ms) dos prompts enviados, só dos últimos 7 dias. */
  usage?: number[];
}

/** Nó Portal: navegador embutido. */
export interface PortalConfig {
  url: string;
  viewport?: "full" | "desktop" | "tablet" | "mobile";
  /** "browser" = Chrome/Edge headless via CDP (padrão); "frame" = iframe simples; "device" = Android/iOS. */
  engine?: "browser" | "frame" | "device";
  /** engine "device": id do aparelho (adb serial ou UDID do simulador) e tipo. */
  device?: { id: string; kind: "android" | "ios"; name: string };
  userAgent?: string;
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
  /** Ligações entre workspaces. */
  links?: CrossLink[];
  prompts?: SavedPrompt[];
  routines?: Routine[];
  /** "Abrir com": app lembrado por extensão. */
  openWith?: Record<string, string>;
  accounts?: Account[];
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
  binder: { w: 380, h: 380 },
  squad: { w: 860, h: 500 },
};

export const MIN_NODE_SIZE = { w: 120, h: 60 };

export function newId(): Id {
  return crypto.randomUUID();
}
