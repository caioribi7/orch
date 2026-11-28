/**
 * Liga os stores ao disco (~/.orch/).
 *
 *   state.json                      Hubs, workspaces, preferências
 *   workspaces/<id>/canvas.json     nós + câmera de cada workspace
 *
 * Gravação com debounce (espera o usuário parar um instante) e flush ao fechar a janela.
 */
import type { CanvasFile, Id } from "@/core/model";
import { migrateCanvas, migrateState } from "@/core/migrations";
import { debounced, readJson, removePath, writeJson } from "@/core/storage";
import { toStateFile, useApp } from "./appStore";
import { useCanvas } from "./canvasStore";
import { flushNotes } from "@/notes/noteStore";
import { markForSeed, seedCanvas } from "./seed";

const canvasPath = (id: Id) => `workspaces/${id}/canvas.json`;

const loading = new Set<Id>();

export async function loadCanvas(wsId: Id): Promise<void> {
  if (useCanvas.getState().canvases[wsId] || loading.has(wsId)) return;
  loading.add(wsId);
  try {
    const raw = await readJson<unknown>(canvasPath(wsId));
    const file = raw ? migrateCanvas(raw) : seedCanvas(wsId);
    useCanvas.getState().init(wsId, file.doc, file.camera);
  } finally {
    loading.delete(wsId);
  }
}

export async function copyCanvas(fromId: Id, toId: Id): Promise<void> {
  const raw = await readJson<unknown>(canvasPath(fromId));
  const live = useCanvas.getState().canvases[fromId];
  const file: CanvasFile = live
    ? { version: 1, doc: live.doc, camera: live.camera }
    : migrateCanvas(raw);
  await writeJson(canvasPath(toId), file);
}

export async function deleteCanvasFiles(wsId: Id): Promise<void> {
  useCanvas.getState().drop(wsId);
  await removePath(`workspaces/${wsId}`);
}

const saveState = debounced(() => {
  void writeJson("state.json", toStateFile(useApp.getState()));
}, 300);

const canvasSavers = new Map<Id, ReturnType<typeof debounced<[]>>>();
function saverFor(wsId: Id) {
  let s = canvasSavers.get(wsId);
  if (!s) {
    s = debounced(() => {
      const c = useCanvas.getState().canvases[wsId];
      if (!c) return;
      const file: CanvasFile = { version: 1, doc: c.doc, camera: c.camera };
      void writeJson(canvasPath(wsId), file);
    }, 500);
    canvasSavers.set(wsId, s);
  }
  return s;
}

export async function startPersistence(): Promise<void> {
  const raw = await readJson<unknown>("state.json");
  const file = migrateState(raw);
  useApp.getState().hydrate(file);
  if (!raw) {
    if (file.activeWorkspaceId) markForSeed(file.activeWorkspaceId);
    saveState();
  }

  useApp.subscribe((s, prev) => {
    if (
      s.hubs !== prev.hubs ||
      s.workspaces !== prev.workspaces ||
      s.activeHubId !== prev.activeHubId ||
      s.activeWorkspaceId !== prev.activeWorkspaceId ||
      s.ui !== prev.ui ||
      s.roles !== prev.roles ||
      s.prompts !== prev.prompts ||
      s.routines !== prev.routines ||
      s.openWith !== prev.openWith ||
      s.accounts !== prev.accounts
    )
      saveState();
  });

  useCanvas.subscribe((s, prev) => {
    for (const [id, c] of Object.entries(s.canvases)) {
      const p = prev.canvases[id];
      if (!p || p.doc !== c.doc || p.camera !== c.camera) saverFor(id)();
    }
  });

  window.addEventListener("beforeunload", () => {
    saveState.flush();
    for (const s of canvasSavers.values()) s.flush();
    flushNotes();
  });
}
