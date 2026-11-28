/**
 * Estado global do app: Hubs, workspaces e preferências de interface.
 * Persistido em ~/.orch/state.json (ver state/persist.ts).
 */
import { create } from "zustand";
import { type AppStateFile, type CrossLink, type Hub, type Id, type Role, type UiPrefs, type Workspace, newId } from "@/core/model";
import { defaultState, defaultWorkspace } from "@/core/migrations";

interface AppState extends AppStateFile {
  hydrated: boolean;
  hydrate(file: AppStateFile): void;

  createWorkspace(init: Partial<Workspace> & { name: string }): Id;
  updateWorkspace(id: Id, patch: Partial<Workspace>): void;
  deleteWorkspace(id: Id): void;
  duplicateWorkspace(id: Id, copySuffix: string): Id | null;
  moveWorkspaceToHub(id: Id, hubId: Id): void;
  reorderWorkspace(id: Id, beforeId: Id | null): void;
  setActiveWorkspace(id: Id): void;
  cycleWorkspace(dir: 1 | -1): void;

  createHub(init: Omit<Hub, "id">): Id;
  updateHub(id: Id, patch: Partial<Hub>): void;
  deleteHub(id: Id): void;
  setActiveHub(id: Id): void;
  reorderHub(id: Id, beforeId: Id | null): void;

  setUi(patch: Partial<UiPrefs>): void;

  saveRole(role: Role): void;
  deleteRole(id: Id): void;

  /** Liga dois nós de workspaces diferentes (não duplica o par). Devolve o id ou null. */
  addLink(a: CrossLink["a"], b: CrossLink["b"]): Id | null;
  removeLinks(ids: Id[]): void;
}

export function toStateFile(s: AppStateFile): AppStateFile {
  return {
    version: 1,
    hubs: s.hubs,
    workspaces: s.workspaces,
    activeHubId: s.activeHubId,
    activeWorkspaceId: s.activeWorkspaceId,
    ui: s.ui,
    roles: s.roles,
    links: s.links ?? [],
    prompts: s.prompts ?? [],
    routines: s.routines ?? [],
    openWith: s.openWith ?? {},
    accounts: s.accounts ?? [],
  };
}

function moveBefore<T extends { id: Id }>(list: T[], id: Id, beforeId: Id | null): T[] {
  const item = list.find((x) => x.id === id);
  if (!item || id === beforeId) return list;
  const rest = list.filter((x) => x.id !== id);
  const idx = beforeId ? rest.findIndex((x) => x.id === beforeId) : -1;
  if (idx < 0) return [...rest, item];
  return [...rest.slice(0, idx), item, ...rest.slice(idx)];
}

export const useApp = create<AppState>()((set, get) => ({
  ...defaultState(),
  hydrated: false,

  hydrate(file) {
    set({ ...file, hydrated: true });
  },

  createWorkspace(init) {
    const hubId = init.hubId ?? get().activeHubId;
    const ws: Workspace = { ...defaultWorkspace(hubId, init.name), ...init, hubId, id: newId() };
    set((s) => ({ workspaces: [...s.workspaces, ws], activeWorkspaceId: ws.id, activeHubId: hubId }));
    return ws.id;
  },

  updateWorkspace(id, patch) {
    set((s) => ({ workspaces: s.workspaces.map((w) => (w.id === id ? { ...w, ...patch, id } : w)) }));
  },

  deleteWorkspace(id) {
    set((s) => {
      const workspaces = s.workspaces.filter((w) => w.id !== id);
      const links = (s.links ?? []).filter((l) => l.a.ws !== id && l.b.ws !== id);
      let activeWorkspaceId = s.activeWorkspaceId;
      if (activeWorkspaceId === id) {
        activeWorkspaceId = workspaces.find((w) => w.hubId === s.activeHubId)?.id ?? null;
      }
      return { workspaces, activeWorkspaceId, links };
    });
  },

  duplicateWorkspace(id, copySuffix) {
    const src = get().workspaces.find((w) => w.id === id);
    if (!src) return null;
    const copy: Workspace = { ...src, id: newId(), name: `${src.name} ${copySuffix}` };
    set((s) => {
      const idx = s.workspaces.findIndex((w) => w.id === id);
      const workspaces = [...s.workspaces];
      workspaces.splice(idx + 1, 0, copy);
      return { workspaces };
    });
    return copy.id;
  },

  moveWorkspaceToHub(id, hubId) {
    set((s) => {
      const workspaces = s.workspaces.map((w) => (w.id === id ? { ...w, hubId } : w));
      let activeWorkspaceId = s.activeWorkspaceId;
      if (activeWorkspaceId === id && hubId !== s.activeHubId) {
        activeWorkspaceId = workspaces.find((w) => w.hubId === s.activeHubId)?.id ?? null;
      }
      return { workspaces, activeWorkspaceId };
    });
  },

  reorderWorkspace(id, beforeId) {
    set((s) => ({ workspaces: moveBefore(s.workspaces, id, beforeId) }));
  },

  setActiveWorkspace(id) {
    const ws = get().workspaces.find((w) => w.id === id);
    if (ws) set({ activeWorkspaceId: id, activeHubId: ws.hubId });
  },

  cycleWorkspace(dir) {
    const s = get();
    const list = s.workspaces.filter((w) => w.hubId === s.activeHubId);
    if (list.length === 0) return;
    const i = list.findIndex((w) => w.id === s.activeWorkspaceId);
    const next = list[(i + dir + list.length) % list.length]!;
    set({ activeWorkspaceId: next.id });
  },

  createHub(init) {
    const hub: Hub = { ...init, id: newId() };
    set((s) => ({ hubs: [...s.hubs, hub], activeHubId: hub.id, activeWorkspaceId: null }));
    return hub.id;
  },

  updateHub(id, patch) {
    set((s) => ({ hubs: s.hubs.map((h) => (h.id === id ? { ...h, ...patch, id } : h)) }));
  },

  deleteHub(id) {
    set((s) => {
      const first = s.hubs[0];
      // O primeiro Hub nunca é apagado: ele recebe os workspaces dos outros.
      if (!first || first.id === id) return {};
      const workspaces = s.workspaces.map((w) => (w.hubId === id ? { ...w, hubId: first.id } : w));
      const switching = s.activeHubId === id;
      return {
        hubs: s.hubs.filter((h) => h.id !== id),
        workspaces,
        activeHubId: switching ? first.id : s.activeHubId,
        activeWorkspaceId: switching
          ? (workspaces.find((w) => w.hubId === first.id)?.id ?? null)
          : s.activeWorkspaceId,
      };
    });
  },

  setActiveHub(id) {
    set((s) => {
      if (s.activeHubId === id) return {};
      const ws = s.workspaces.find((w) => w.hubId === id);
      return { activeHubId: id, activeWorkspaceId: ws?.id ?? null };
    });
  },

  reorderHub(id, beforeId) {
    set((s) => {
      const first = s.hubs[0];
      // O primeiro Hub fica sempre em primeiro.
      if (!first || id === first.id || beforeId === first.id) return {};
      return { hubs: moveBefore(s.hubs, id, beforeId) };
    });
  },

  setUi(patch) {
    set((s) => ({ ui: { ...s.ui, ...patch } }));
  },

  saveRole(role) {
    set((s) => ({
      roles: s.roles.some((r) => r.id === role.id) ? s.roles.map((r) => (r.id === role.id ? role : r)) : [...s.roles, role],
    }));
  },

  deleteRole(id) {
    set((s) => ({ roles: s.roles.filter((r) => r.id !== id) }));
  },

  addLink(a, b) {
    if (a.ws === b.ws || a.node === b.node) return null;
    const same = (x: CrossLink["a"], y: CrossLink["a"]) => x.ws === y.ws && x.node === y.node;
    const links = get().links ?? [];
    if (links.some((l) => (same(l.a, a) && same(l.b, b)) || (same(l.a, b) && same(l.b, a)))) return null;
    const id = newId();
    set({ links: [...links, { id, a, b }] });
    return id;
  },

  removeLinks(ids) {
    set((s) => ({ links: (s.links ?? []).filter((l) => !ids.includes(l.id)) }));
  },
}));

export const useActiveWorkspace = () =>
  useApp((s) => s.workspaces.find((w) => w.id === s.activeWorkspaceId) ?? null);
