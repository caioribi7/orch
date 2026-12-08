/**
 * Conteúdo de exemplo mostrado só na primeira vez que o ORCH abre,
 * para o canvas não começar vazio. Workspaces novos começam em branco.
 */
import type { CanvasFile, Id } from "@/core/model";
import { emptyCanvas } from "@/core/migrations";
import { addNode, makeNode } from "@/canvas/ops";
import i18n from "@/core/i18n";

const toSeed = new Set<Id>();

export function markForSeed(wsId: Id) {
  toSeed.add(wsId);
}

export function seedCanvas(wsId: Id): CanvasFile {
  const file = emptyCanvas();
  if (!toSeed.has(wsId)) return file;
  toSeed.delete(wsId);
  let doc = file.doc;
  doc = addNode(doc, { ...makeNode("terminal", { x: 80, y: 80, w: 560, h: 340 }, i18n.t("seed.lead")), color: "#2F6BFF" });
  doc = addNode(doc, { ...makeNode("terminal", { x: 760, y: 180, w: 560, h: 300 }, i18n.t("seed.reviewer")), color: "#8F8F8F" });
  doc = addNode(doc, makeNode("note", { x: 80, y: 480, w: 360, h: 260 }, i18n.t("seed.plan")));
  doc = addNode(doc, makeNode("text", { x: 760, y: 80, w: 400, h: 60 }, i18n.t("seed.welcome")));
  return { ...file, doc, camera: { x: 40, y: 20, zoom: 0.85 } };
}
