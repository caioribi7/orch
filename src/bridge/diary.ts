/**
 * Diário de progresso: uma nota por workspace (`note.diary`) onde os agentes registram o que
 * fizeram e decidiram (`orch log`). Recrutar, dispensar e trocar papel entram sozinhos.
 *
 * Na primeira vez a nota é criada ao lado de quem escreveu; quem escreve passa a estar ligado a
 * ela (assim também consegue lê-la).
 */
import i18n from "@/core/i18n";
import type { CanvasDoc, Id } from "@/core/model";
import { useCanvas } from "@/state/canvasStore";
import { flushNotes, loadNote, setNoteText, useNotes } from "@/notes/noteStore";
import * as ops from "@/canvas/ops";
import { addLinkedNode } from "@/canvas/cables/actions";
import { connect, neighbors } from "@/canvas/cables/edges";
import { squadOf } from "@/canvas/squads";

export function diaryOf(doc: CanvasDoc): Id | undefined {
  return Object.values(doc.nodes).find((n) => n.kind === "note" && n.note?.diary)?.id;
}

/** Linha do diário: "- 2026-11-28 14:05 · **Nome**: texto". */
export function diaryLine(author: string, text: string, at = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  const stamp = `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())} ${pad(at.getHours())}:${pad(at.getMinutes())}`;
  return `- ${stamp} · **${author.replace(/\*/g, "")}**: ${text.replace(/\s*\n\s*/g, " ").trim()}`;
}

/** Anexa ao diário do workspace (cria se preciso) e liga o autor a ele. Devolve o id da nota. */
export async function appendDiary(wsId: Id, authorId: Id, text: string): Promise<Id | null> {
  const c = useCanvas.getState().canvases[wsId];
  const author = c?.doc.nodes[authorId];
  if (!c || !author) return null;
  let id = diaryOf(c.doc);
  let fresh = false;
  if (!id) {
    const node = addLinkedNode(wsId, authorId, "note", i18n.t("diary.title"));
    if (!node) return null;
    id = node.id;
    fresh = true;
    const d = useCanvas.getState().canvases[wsId]!.doc;
    useCanvas.getState().setDoc(wsId, ops.updateNodes(d, [id], (n) => ({ ...n, note: { ...n.note, fixedTitle: true, diary: true } })));
  } else {
    const d = useCanvas.getState().canvases[wsId]!.doc;
    const self = squadOf(d, authorId)?.id ?? authorId;
    if (!neighbors(d, self).includes(id) && !neighbors(d, self).some((n) => d.nodes[n]?.binder?.pages.includes(id!))) {
      useCanvas.getState().commit(wsId, connect(d, self, [id]).doc);
    }
  }
  await loadNote(wsId, id);
  const cur = useNotes.getState().notes[id]?.text ?? "";
  const head = fresh || !cur.trim() ? `# ${i18n.t("diary.title")}\n\n` : cur.endsWith("\n") ? cur : `${cur}\n`;
  setNoteText(wsId, id, `${head}${diaryLine(author.title, text)}\n`);
  flushNotes();
  return id;
}
