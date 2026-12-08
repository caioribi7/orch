/**
 * Migrações dos arquivos salvos.
 *
 * Regra: quando o formato mudar, suba `version` e adicione um passo aqui que converte
 * a versão anterior. Nunca apague passos antigos: alguém pode abrir um arquivo de meses atrás.
 */
import {
  type AppStateFile,
  type CanvasFile,
  type Hub,
  type Workspace,
  newId,
} from "./model";

export const STATE_VERSION = 1;
export const CANVAS_VERSION = 1;

/** Cores que o usuário pode dar a hubs, workspaces e nós: os tons Mono + os accents da marca. */
export const ACCENT_CHOICES = [
  "#FFFFFF",
  "#8F8F8F",
  "#4A4A4A",
  "#FF3B30",
  "#2F6BFF",
  "#FF2D87",
  "#2BD576",
  "#FFD23F",
];

export function defaultHub(): Hub {
  return { id: newId(), name: "Principal", icon: "home", color: "#8F8F8F" };
}

export function defaultWorkspace(hubId: string, name: string): Workspace {
  return {
    id: newId(),
    hubId,
    name,
    icon: "terminal-square",
    color: "#8F8F8F",
    dir: "",
    agentInstructions: "",
    background: "grid",
  };
}

export function defaultState(): AppStateFile {
  const hub = defaultHub();
  const ws = defaultWorkspace(hub.id, "Meu primeiro workspace");
  return {
    version: 1,
    hubs: [hub],
    workspaces: [ws],
    activeHubId: hub.id,
    activeWorkspaceId: ws.id,
    ui: {
      theme: "dark",
      locale: "pt-BR",
      sidebarCollapsed: false,
      minimapVisible: true,
      termDark: "orch-dark",
      termLight: "orch-light",
      keepAwake: false,
      notifications: true,
    },
    roles: [],
    links: [],
  };
}

/** Recebe qualquer coisa lida do disco e devolve um estado válido (ou o padrão). */
export function migrateState(raw: unknown): AppStateFile {
  if (!raw || typeof raw !== "object") return defaultState();
  const r = raw as Partial<AppStateFile> & { version?: number };
  if (r.version !== STATE_VERSION) {
    // Ainda não existe versão anterior. Futuras migrações entram aqui (if r.version === 1 ...).
    if (typeof r.version === "number" && r.version > STATE_VERSION) {
      console.warn("[orch] state.json de uma versão mais nova do ORCH; usando assim mesmo");
    }
  }
  const base = defaultState();
  const hubs = Array.isArray(r.hubs) && r.hubs.length > 0 ? r.hubs : base.hubs;
  const hubIds = new Set(hubs.map((h) => h.id));
  const firstHub = hubs[0]!.id;
  const workspaces = (Array.isArray(r.workspaces) ? r.workspaces : []).map((w) => ({
    ...defaultWorkspace(firstHub, w.name ?? "Workspace"),
    ...w,
    hubId: hubIds.has(w.hubId) ? w.hubId : firstHub,
  }));
  const activeHubId = r.activeHubId && hubIds.has(r.activeHubId) ? r.activeHubId : firstHub;
  const activeWorkspaceId =
    r.activeWorkspaceId && workspaces.some((w) => w.id === r.activeWorkspaceId)
      ? r.activeWorkspaceId
      : (workspaces.find((w) => w.hubId === activeHubId)?.id ?? null);
  return {
    version: 1,
    hubs,
    workspaces,
    activeHubId,
    activeWorkspaceId,
    ui: { ...base.ui, ...(r.ui ?? {}) },
    roles: Array.isArray(r.roles) ? r.roles.filter((x) => x && typeof x.id === "string") : [],
    links: Array.isArray(r.links)
      ? r.links.filter((l) => l && typeof l.id === "string" && l.a?.ws && l.a?.node && l.b?.ws && l.b?.node)
      : [],
    ...(Array.isArray(r.prompts) ? { prompts: r.prompts.filter((x) => x && typeof x.id === "string" && typeof x.text === "string") } : {}),
    ...(Array.isArray(r.routines) ? { routines: r.routines.filter((x) => x && typeof x.id === "string" && typeof x.node === "string") } : {}),
    ...(r.openWith && typeof r.openWith === "object" ? { openWith: r.openWith } : {}),
    ...(Array.isArray(r.accounts) ? { accounts: r.accounts.filter((x) => x && typeof x.id === "string" && typeof x.dir === "string") } : {}),
  };
}

export function emptyCanvas(): CanvasFile {
  return { version: 1, doc: { nodes: {}, order: [] }, camera: { x: 0, y: 0, zoom: 1 } };
}

export function migrateCanvas(raw: unknown): CanvasFile {
  if (!raw || typeof raw !== "object") return emptyCanvas();
  const r = raw as Partial<CanvasFile>;
  const doc = r.doc && typeof r.doc === "object" ? r.doc : emptyCanvas().doc;
  const nodes = doc.nodes ?? {};
  // Garante que `order` e `nodes` concordam (arquivo editado à mão, por exemplo).
  const order = (doc.order ?? []).filter((id) => id in nodes);
  for (const id of Object.keys(nodes)) if (!order.includes(id)) order.push(id);
  const cam = r.camera;
  const camera =
    cam && Number.isFinite(cam.x) && Number.isFinite(cam.y) && cam.zoom > 0
      ? cam
      : emptyCanvas().camera;
  const extra = {
    ...(doc.edges && typeof doc.edges === "object" ? { edges: doc.edges } : {}),
    ...(doc.ties && typeof doc.ties === "object" ? { ties: doc.ties } : {}),
  };
  return { version: 1, doc: { nodes, order, ...extra }, camera };
}
