/**
 * Comandos do CLI `orch`, executados pelo app (o CLI só repassa os argumentos).
 *
 * Regra de alcance: quem pede é sempre um nó (o terminal do agente) e ele só enxerga os nós
 * ligados a ele por cabo. Um binder ligado dá acesso a todas as páginas.
 *
 * A saída é para agentes, por isso em inglês (como a skill). A parte pura (achar pares, ler
 * argumentos) fica exportada para os testes.
 */
import type { CanvasDoc, CanvasNode, Id } from "@/core/model";
import { isTauri } from "@/core/storage";
import { toast } from "@/design/ui/Toast";
import { useApp } from "@/state/appStore";
import { useCanvas } from "@/state/canvasStore";
import { flushNotes, loadNote, noteText, setNoteText, useNotes } from "@/notes/noteStore";
import { presetById } from "@/terminals/presets";
import { typeIntoTerminal, useTerminals } from "@/terminals/sessions";
import { GRID } from "@/core/model";
import * as ops from "@/canvas/ops";
import { edgeBetween, neighbors } from "@/canvas/cables/edges";
import { addLinkedNode } from "@/canvas/cables/actions";
import { pulseEdges } from "@/canvas/cables/cableStore";

export interface Reply {
  ok: boolean;
  text?: string;
  data?: unknown;
  error?: string;
}

const ok = (text: string, data?: unknown): Reply => ({ ok: true, text, ...(data !== undefined ? { data } : {}) });
const fail = (error: string): Reply => ({ ok: false, error });

export const HELP = `orch — talk to the nodes wired to you on the ORCH canvas

  orch list                         wired agents, notes and binders
  orch whoami                       your name and workspace
  orch ask <peer> <message> [--wait N]   message an agent; --wait blocks up to N s for the reply
  orch send <peer> <message>        message an agent, no reply expected
  orch reply <id> <message>         answer a message you received ([ORCH] m7 ...)
  orch notes                        list wired notes (binder pages included)
  orch notes read <note>
  orch notes write <note> <text|->  replace content ("-" = stdin)
  orch notes append <note> <text|->
  orch notes new <title> [text|-]   create a wired note next to you
  orch notify <message>             desktop notification
  orch rename [<peer>] <name>       rename yourself or a wired note/agent
  orch color [<peer>] <#hex>        change color
  orch arrange                      line up wired nodes next to you
  --json                            machine-readable output

Peers: name (case-insensitive, unique prefix ok) or the number from "orch list".`;

// ---------- parte pura ----------

/** Separa `--flag valor` dos argumentos posicionais. */
export function parseArgs(argv: string[]): { pos: string[]; wait?: number; force: boolean } {
  const pos: string[] = [];
  let wait: number | undefined;
  let force = false;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    if (a === "--wait") {
      const n = Number(argv[++i]);
      if (Number.isFinite(n) && n > 0) wait = Math.min(n, 880);
    } else if (a === "--force") force = true;
    else pos.push(a);
  }
  return { pos, wait, force };
}

/** Nós ao alcance de `me`: os ligados por cabo (na ordem dos cabos) + páginas dos binders ligados. */
export function reachable(doc: CanvasDoc, me: Id): CanvasNode[] {
  const out: CanvasNode[] = [];
  for (const id of neighbors(doc, me)) {
    const n = doc.nodes[id];
    if (!n) continue;
    out.push(n);
    for (const p of n.binder?.pages ?? []) if (doc.nodes[p]) out.push(doc.nodes[p]!);
  }
  return out;
}

/** Acha um par por número da lista, id, nome exato ou prefixo único (sem diferenciar maiúsculas). */
export function findPeer(list: CanvasNode[], query: string, what = "node"): CanvasNode | string {
  const q = query.trim().replace(/^#/, "");
  if (!q) return "missing peer name";
  if (/^\d+$/.test(q) && list[Number(q) - 1]) return list[Number(q) - 1]!;
  const byId = list.find((n) => n.id === q);
  if (byId) return byId;
  const lower = q.toLocaleLowerCase();
  const exact = list.filter((n) => n.title.toLocaleLowerCase() === lower);
  if (exact.length === 1) return exact[0]!;
  const pre = list.filter((n) => n.title.toLocaleLowerCase().startsWith(lower));
  if (pre.length === 1) return pre[0]!;
  const names = list.map((n) => `"${n.title}"`).join(", ") || `(no ${what} is wired to you)`;
  return pre.length > 1 || exact.length > 1 ? `"${query}" is ambiguous: ${names}` : `no wired ${what} named "${query}". Wired: ${names}`;
}

export function where(nodeId: Id): { wsId: Id; doc: CanvasDoc } | null {
  for (const [wsId, c] of Object.entries(useCanvas.getState().canvases)) {
    if (c.doc.nodes[nodeId]) return { wsId, doc: c.doc };
  }
  return null;
}

// ---------- mensagens ----------

interface Msg {
  id: string;
  wsId: Id;
  from: Id;
  to: Id;
  waiting?: (text: string) => void;
}

const messages = new Map<string, Msg>();
let seq = 0;

function kindLabel(n: CanvasNode): string {
  if (n.kind === "terminal") {
    const p = n.term ? presetById(n.term.preset) : null;
    const st = useTerminals.getState().status[n.id];
    const state = !st ? "not running" : st.attention ? "waiting for input" : st.state === "running" ? "running" : st.state;
    return `agent${p && p.id !== "shell" ? ` (${p.label})` : " (shell)"} · ${state}`;
  }
  if (n.kind === "binder") return `binder (${n.binder?.pages.length ?? 0} pages)`;
  if (n.kind === "note") return `note${n.note?.readOnly ? " (read-only)" : ""}`;
  return n.kind;
}

function deliver(wsId: Id, me: Id, to: CanvasNode, text: string, force: boolean): string | null {
  if (to.kind !== "terminal" || !to.term) return `"${to.title}" is not an agent terminal`;
  if (to.term.preset === "shell" && !to.term.command && !force) {
    return `"${to.title}" is a plain shell: the message would run as a command. Use --force if an agent is running there.`;
  }
  if (!typeIntoTerminal(to.id, text)) return `"${to.title}" is not running`;
  const d = useCanvas.getState().canvases[wsId]?.doc;
  const e = d && edgeBetween(d, me, to.id);
  if (e) pulseEdges([e.id]);
  return null;
}

function joinText(parts: string[], stdin?: string): string {
  return parts.map((p) => (p === "-" ? (stdin ?? "") : p)).join(" ").trim();
}

// ---------- execução ----------

export async function runCommand(me: Id, argv: string[], stdin?: string): Promise<Reply> {
  const loc = where(me);
  if (!loc) return fail("this terminal is not on any open canvas");
  const { wsId } = loc;
  const doc = () => useCanvas.getState().canvases[wsId]!.doc;
  const self = doc().nodes[me]!;
  const { pos, wait, force } = parseArgs(argv);
  const [cmd = "help", ...rest] = pos;
  const peers = reachable(doc(), me);
  const peer = (q: string | undefined) => findPeer(peers, q ?? "");

  switch (cmd) {
    case "help":
    case "--help":
    case "-h":
      return ok(HELP);

    case "whoami": {
      const ws = useApp.getState().workspaces.find((w) => w.id === wsId);
      return ok(`${self.title} @ ${ws?.name ?? "?"} (id ${me})`, { id: me, name: self.title, workspace: ws?.name });
    }

    case "list": {
      if (!peers.length) return ok("Nothing is wired to you. Ask the user to connect you with a cable.", []);
      const lines = peers.map((n, i) => `${i + 1}. ${n.title} — ${kindLabel(n)}`);
      return ok(lines.join("\n"), peers.map((n) => ({ id: n.id, name: n.title, kind: n.kind })));
    }

    case "ask":
    case "send": {
      const to = peer(rest[0]);
      if (typeof to === "string") return fail(to);
      const body = joinText(rest.slice(1), stdin);
      if (!body) return fail(`usage: orch ${cmd} <peer> <message>`);
      const id = `m${++seq}`;
      const text =
        cmd === "ask"
          ? `[ORCH] ${id} from "${self.title}": ${body}\n(reply with: orch reply ${id} "<your answer>")`
          : `[ORCH] ${id} from "${self.title}" (no reply needed): ${body}`;
      const msg: Msg = { id, wsId, from: me, to: to.id };
      messages.set(id, msg);
      const err = deliver(wsId, me, to, text, force);
      if (err) {
        messages.delete(id);
        return fail(err);
      }
      if (cmd === "send" || !wait) {
        return ok(cmd === "ask" ? `sent ${id} to ${to.title}; the reply will arrive in your terminal` : `sent ${id} to ${to.title}`, { id });
      }
      const answer = await new Promise<string | null>((resolve) => {
        const timer = window.setTimeout(() => {
          msg.waiting = undefined;
          resolve(null);
        }, wait * 1000);
        msg.waiting = (t) => {
          window.clearTimeout(timer);
          resolve(t);
        };
      });
      return answer == null
        ? ok(`no reply to ${id} after ${wait}s; it will arrive in your terminal when ${to.title} answers`, { id, reply: null })
        : ok(answer, { id, reply: answer });
    }

    case "reply": {
      const id = rest[0] ?? "";
      const msg = messages.get(id);
      if (!msg || msg.to !== me) return fail(`no message ${id || "(missing id)"} addressed to you`);
      const body = joinText(rest.slice(1), stdin);
      if (!body) return fail("usage: orch reply <id> <message>");
      const d = useCanvas.getState().canvases[msg.wsId]?.doc;
      const from = d?.nodes[msg.from];
      if (!d || !from) return fail("the sender is gone");
      const e = edgeBetween(d, me, msg.from);
      if (!e) return fail(`you are no longer wired to "${from.title}"`);
      pulseEdges([e.id]);
      if (msg.waiting) {
        msg.waiting(body);
        msg.waiting = undefined;
        return ok(`replied to ${id}`);
      }
      const err = deliver(msg.wsId, me, from, `[ORCH] reply to ${id} from "${self.title}": ${body}`, true);
      return err ? fail(err) : ok(`replied to ${id}`);
    }

    case "notes":
      return notesCmd(wsId, me, peers, rest, stdin);

    case "notify": {
      const body = joinText(rest, stdin);
      if (!body) return fail("usage: orch notify <message>");
      toast(`${self.title}: ${body}`);
      if (isTauri && useApp.getState().ui.notifications) {
        const n = await import("@tauri-apps/plugin-notification");
        if (await n.isPermissionGranted()) n.sendNotification({ title: `ORCH · ${self.title}`, body });
      }
      return ok("notified");
    }

    case "rename":
    case "color": {
      const [a, b] = rest;
      if (!a) return fail(`usage: orch ${cmd} [<peer>] <value>`);
      const target = b === undefined ? self : peer(a);
      if (typeof target === "string") return fail(target);
      const value = (b ?? a).trim();
      if (cmd === "color" && !/^#[0-9a-f]{3}([0-9a-f]{3})?$/i.test(value)) return fail("color must be #rgb or #rrggbb");
      if (cmd === "rename" && !value) return fail("empty name");
      const c = useCanvas.getState().canvases[wsId]!;
      useCanvas.getState().commit(
        wsId,
        ops.updateNodes(c.doc, [target.id], (n) =>
          cmd === "color"
            ? { ...n, color: value }
            : { ...n, title: value.slice(0, 80), ...(n.note ? { note: { ...n.note, fixedTitle: true } } : {}) },
        ),
      );
      return ok(`${cmd === "color" ? "color" : "name"} of ${target.title} set to ${value}`);
    }

    case "arrange": {
      const c = useCanvas.getState().canvases[wsId]!;
      const ids = neighbors(c.doc, me).filter((id) => c.doc.order.includes(id) && !c.doc.nodes[id]?.locked);
      if (!ids.length) return ok("nothing to arrange");
      let y = self.y;
      const x = self.x + self.w + GRID * 4;
      const next = ops.updateNodes(c.doc, ids, (n) => {
        const out = { ...n, x, y };
        y += n.h + GRID * 2;
        return out;
      });
      useCanvas.getState().commit(wsId, next);
      return ok(`arranged ${ids.length} node(s)`);
    }

    default:
      return fail(`unknown command "${cmd}". Run: orch help`);
  }
}

async function notesCmd(wsId: Id, me: Id, peers: CanvasNode[], rest: string[], stdin?: string): Promise<Reply> {
  const notes = peers.filter((n) => n.kind === "note");
  const [sub = "list", name, ...text] = rest;
  if (sub === "list" || sub === "ls") {
    if (!notes.length) return ok("No notes are wired to you.", []);
    return ok(
      notes.map((n, i) => `${i + 1}. ${n.title}${n.note?.readOnly ? " (read-only)" : ""}`).join("\n"),
      notes.map((n) => ({ id: n.id, name: n.title, readOnly: !!n.note?.readOnly })),
    );
  }
  if (sub === "new") {
    if (!name) return fail("usage: orch notes new <title> [text|-]");
    const node = addLinkedNode(wsId, me, "note", name);
    if (!node) return fail("could not create the note");
    const c = useCanvas.getState().canvases[wsId]!;
    useCanvas.getState().setDoc(wsId, ops.updateNodes(c.doc, [node.id], (n) => ({ ...n, note: { ...n.note, fixedTitle: true } })));
    const body = joinText(text, stdin);
    await loadNote(wsId, node.id);
    setNoteText(wsId, node.id, body);
    flushNotes();
    return ok(`created note "${name}"`, { id: node.id });
  }
  const target = findPeer(notes, name ?? "", "note");
  if (typeof target === "string") return fail(name ? target : `usage: orch notes ${sub} <note>`);
  const d = useCanvas.getState().canvases[wsId]!.doc;
  const owner = edgeBetween(d, me, target.id) ?? Object.values(d.edges ?? {}).find((e) => (e.a === me || e.b === me) && d.nodes[e.a === me ? e.b : e.a]?.binder?.pages.includes(target.id));
  if (owner) pulseEdges([owner.id]);
  switch (sub) {
    case "read":
    case "cat":
      return ok(await noteText(wsId, target.id));
    case "write":
    case "append": {
      if (target.note?.readOnly) return fail(`"${target.title}" is read-only`);
      const body = joinText(text, stdin);
      await loadNote(wsId, target.id);
      const cur = useNotes.getState().notes[target.id]?.text ?? "";
      const next = sub === "append" ? `${cur}${cur && !cur.endsWith("\n") ? "\n" : ""}${body}\n` : body;
      setNoteText(wsId, target.id, next);
      flushNotes();
      return ok(`${sub === "append" ? "appended to" : "wrote"} "${target.title}"`);
    }
    default:
      return fail(`unknown notes command "${sub}" (list, read, write, append, new)`);
  }
}
