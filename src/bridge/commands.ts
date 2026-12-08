/**
 * Comandos do CLI `orch`, executados pelo app (o CLI só repassa os argumentos).
 *
 * Regra de alcance: quem pede é sempre um nó (o terminal do agente) e ele só enxerga os nós
 * ligados a ele por cabo:
 * - binder ligado → todas as páginas; squad ligada → todos os membros;
 * - membros da mesma squad se enxergam e herdam os cabos da squad;
 * - ligação entre workspaces (state.json) conta como cabo ("Nome @ Workspace").
 * Recrutar, dispensar, trocar papel, mexer em papéis e squads é só para o Lead.
 *
 * A saída é para agentes, por isso em inglês (como a skill). A parte pura (achar pares, ler
 * argumentos) fica exportada para os testes.
 */
import i18n from "@/core/i18n";
import { type CanvasDoc, type CanvasNode, GRID, type Id, type Role, newId } from "@/core/model";
import { isTauri } from "@/core/storage";
import { toast } from "@/design/ui/Toast";
import { confirmDialog } from "@/design/ui/Dialog";
import { useApp } from "@/state/appStore";
import { useCanvas } from "@/state/canvasStore";
import { loadCanvas } from "@/state/persist";
import { flushNotes, loadNote, noteText, setNoteText, useNotes } from "@/notes/noteStore";
import { PRESETS, presetById } from "@/terminals/presets";
import { allRoles, isBuiltinRole, roleAgent, setRoleAgent } from "@/terminals/roles";
import { patchTerm, restart, typeIntoTerminal, useTerminals } from "@/terminals/sessions";
import * as ops from "@/canvas/ops";
import { applyDefaults, terminalDefaults } from "@/canvas/defaults";
import { connect, edgeBetween, neighbors } from "@/canvas/cables/edges";
import { addLinkedNode } from "@/canvas/cables/actions";
import { pulseEdges } from "@/canvas/cables/cableStore";
import { linksOf } from "@/canvas/cables/links";
import { addToSquad, dissolveSquad, removeFromSquad, squadOf } from "@/canvas/squads";
import { createSquad, noteActivity } from "@/canvas/squadActions";
import { isFree, spotNear, teamSlots } from "@/canvas/placement";
import { installSkillsFor } from "./skill";
import { appendDiary } from "./diary";

export interface Reply {
  ok: boolean;
  text?: string;
  data?: unknown;
  error?: string;
}

const ok = (text: string, data?: unknown): Reply => ({ ok: true, text, ...(data !== undefined ? { data } : {}) });
const fail = (error: string): Reply => ({ ok: false, error });

export const HELP = `orch — talk to the nodes wired to you on the ORCH canvas

  orch list                         wired agents, notes, binders (and "Name @ Workspace" links)
  orch whoami                       your name, role and workspace
  orch ask <peer> <message> [--wait N]   message an agent; --wait blocks up to N s for the reply
  orch send <peer> <message>        message an agent, no reply expected
  orch reply <id> <message>         answer a message you received ([ORCH] m7 ...)
  orch notes                        list wired notes (binder pages included)
  orch notes read <note>
  orch notes write <note> <text|->  replace content ("-" = stdin)
  orch notes append <note> <text|->
  orch notes new <title> [text|-]   create a wired note next to you
  orch log <text|->                 add a line to the workspace diary (progress, decisions)
  orch notify <message>             desktop notification
  orch rename [<peer>] <name>       rename yourself or a wired note/agent
  orch color [<peer>] <#hex>        change color
  orch arrange                      line up wired nodes next to you
  orch squad [list]                 squads in this workspace
  orch workspace list | orch hub list
  orch roles                        list roles
  orch portal list | open <portal> <url> | url <portal>   wired browser nodes
  orch portal click|type|key|text|dom|eval|console|screenshot <portal> ...   drive the page
  orch device list | screenshot|tap|type|key|open <dev> ...   Android emulator/phone, iOS Simulator
  orch chat [N] | week | since <YYYY-MM-DD>   reread your chat turns with the user
  orch presets                      agent CLIs ORCH knows   orch blueprint list   orch debug (diagnostics)
  orch computer apps | use <app> | snapshot | click X Y | type T | key K | done   (asks the user)
  orch account list                 CLI accounts and their usage
  orch room list                    Branch Rooms (isolated copies) of this workspace
  orch room status <working|blocked|review|done> [room]
  orch routine list                 scheduled prompts of this workspace

Lead only (tick "Lead" on the terminal):
  orch recruit <role> [--agent A] [--account NAME] [--name N] [--task T] [--squad S]
  orch dismiss <agent>              remove a recruit you created
  orch role <agent> <role|none> [--prompt P]   reassign role (restarts, keeps place and cables)
  orch roles new <name> [--color #hex] [--agent A] <instructions|->
  orch roles edit <role> [--name N] [--color #hex] [--agent A] [instructions|-]
  orch roles remove <role>
  orch squad create <name> <agents...|me>   orch squad add <squad> <agents...>
  orch squad remove <agent>   orch squad dissolve <squad>   orch squad rename <squad> <name>
  orch workspace new <name> [--dir path]   (non-Leads: the user is asked first)
  orch workspace move <workspace> --hub <hub>   orch hub new <name>
  orch room create <name> [--copy] [--pr N]     (also allowed inside a room)
  orch blueprint apply <name>       place a saved layout (the user confirms)
  orch room land [room] [merge|squash|rebase|pr]   orch room delete <room>
  orch routine add <agent> --every <min> <prompt|->   orch routine pause|resume|remove <name>

  --json                            machine-readable output
Peers: name (case-insensitive, unique prefix ok) or the number from "orch list".`;

// ---------- parte pura ----------

const VALUE_OPTS = new Set(["account", "agent", "name", "task", "prompt", "color", "dir", "squad", "hub", "pr", "every"]);

/** Separa `--flag valor` dos argumentos posicionais. */
export function parseArgs(argv: string[]): { pos: string[]; wait?: number; force: boolean; opt: Record<string, string> } {
  const pos: string[] = [];
  const opt: Record<string, string> = {};
  let wait: number | undefined;
  let force = false;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    const key = a.startsWith("--") ? a.slice(2) : "";
    if (key === "wait") {
      const n = Number(argv[++i]);
      if (Number.isFinite(n) && n > 0) wait = Math.min(n, 880);
    } else if (key === "force") force = true;
    else if (VALUE_OPTS.has(key) && i + 1 < argv.length) opt[key] = argv[++i]!;
    else pos.push(a);
  }
  return { pos, wait, force, opt };
}

/**
 * Nós ao alcance de `me` no mesmo canvas: colegas de squad, nós ligados por cabo (a `me` ou à
 * squad dele), páginas dos binders e membros das squads ligadas.
 */
export function reachable(doc: CanvasDoc, me: Id): CanvasNode[] {
  const out: CanvasNode[] = [];
  const seen = new Set<Id>([me]);
  const push = (id: Id) => {
    const n = doc.nodes[id];
    if (!n || seen.has(id)) return;
    seen.add(id);
    if (n.kind === "squad") {
      for (const m of n.squad?.members ?? []) push(m);
      return;
    }
    out.push(n);
    for (const p of n.binder?.pages ?? []) push(p);
  };
  const squad = squadOf(doc, me);
  if (squad) {
    seen.add(squad.id);
    for (const m of squad.squad!.members) push(m);
  }
  for (const id of neighbors(doc, squad?.id ?? me)) push(id);
  return out;
}

/** Cabo que liga `a` e `b` (considerando a squad de cada um), para a animação. */
export function cableFor(doc: CanvasDoc, a: Id, b: Id) {
  const ra = squadOf(doc, a)?.id ?? a;
  const rb = squadOf(doc, b)?.id ?? b;
  return edgeBetween(doc, ra, rb);
}

/** Acha um par por número da lista, id, nome exato ou prefixo único (sem diferenciar maiúsculas). */
export function findPeer<T extends CanvasNode>(list: T[], query: string, what = "node"): T | string {
  const q = query.trim().replace(/^#/, "");
  if (!q) return `missing ${what} name`;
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

/** Papel por id, nome ou prefixo único. */
export function findRoleQ(roles: Role[], q: string): Role | string {
  const lower = q.trim().toLocaleLowerCase();
  const pre = roles.filter((r) => r.name.toLocaleLowerCase().startsWith(lower));
  // Id também vale (os papéis prontos têm ids em inglês: lead, builder, reviewer, tester, docs).
  const hit = roles.find((r) => r.id.toLocaleLowerCase() === lower) ?? roles.find((r) => r.name.toLocaleLowerCase() === lower) ?? (lower && pre.length === 1 ? pre[0] : undefined);
  return hit ?? `no role "${q}". Roles: ${roles.map((r) => r.name).join(", ")}`;
}

/** Preset de agente por id, nome ou comando ("claude", "Claude Code"…). */
export function findAgentQ(q: string): string | null {
  const lower = q.trim().toLocaleLowerCase();
  const p = PRESETS.find((x) => x.command && (x.id === lower || x.label.toLocaleLowerCase() === lower || x.command === lower));
  return p?.id ?? null;
}

export function where(nodeId: Id): { wsId: Id; doc: CanvasDoc } | null {
  for (const [wsId, c] of Object.entries(useCanvas.getState().canvases)) {
    if (c.doc.nodes[nodeId]) return { wsId, doc: c.doc };
  }
  return null;
}

// ---------- pares (locais + outros workspaces) ----------

/** Nó ao alcance; `ws` existe quando ele mora em outro workspace (título "Nome @ Workspace"). */
export type Peer = CanvasNode & { ws?: Id };

async function peersOf(wsId: Id, me: Id): Promise<Peer[]> {
  const doc = useCanvas.getState().canvases[wsId]!.doc;
  const out: Peer[] = reachable(doc, me);
  const links = useApp.getState().links ?? [];
  const mine = [me, squadOf(doc, me)?.id].filter((x): x is Id => !!x);
  for (const own of mine) {
    for (const { other } of linksOf(links, wsId, own)) {
      await loadCanvas(other.ws);
      const d = useCanvas.getState().canvases[other.ws]?.doc;
      const n = d?.nodes[other.node];
      if (!d || !n) continue;
      const wsName = useApp.getState().workspaces.find((w) => w.id === other.ws)?.name ?? "?";
      const ids = n.kind === "squad" ? (n.squad?.members ?? []) : [n.id, ...(n.binder?.pages ?? [])];
      for (const id of ids) {
        const x = d.nodes[id];
        if (x && !out.some((o) => o.id === x.id)) out.push({ ...x, title: `${x.title} @ ${wsName}`, ws: other.ws });
      }
    }
  }
  return out;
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

const roleName = (id: string | undefined) => (id ? allRoles(useApp.getState().roles).find((r) => r.id === id)?.name : undefined);

function kindLabel(n: CanvasNode): string {
  if (n.kind === "terminal") {
    const p = n.term ? presetById(n.term.preset) : null;
    const st = useTerminals.getState().status[n.id];
    const state = !st ? "not running" : st.attention ? "waiting for input" : st.state === "running" ? "running" : st.state;
    const role = roleName(n.term?.roleId);
    return `agent${p && p.id !== "shell" ? ` (${p.label})` : " (shell)"}${role ? ` · ${role}` : ""}${n.term?.lead && n.term.roleId !== "lead" ? " · Lead" : ""} · ${state}`;
  }
  if (n.kind === "binder") return `binder (${n.binder?.pages.length ?? 0} pages)`;
  if (n.kind === "note") return `note${n.note?.readOnly ? " (read-only)" : ""}${n.note?.diary ? " (diary)" : ""}`;
  return n.kind;
}

function deliver(wsId: Id, me: Id, to: Peer, text: string, force: boolean): string | null {
  if (to.kind !== "terminal" || !to.term) return `"${to.title}" is not an agent terminal`;
  if (to.term.preset === "shell" && !to.term.command && !force) {
    return `"${to.title}" is a plain shell: the message would run as a command. Use --force if an agent is running there.`;
  }
  if (!typeIntoTerminal(to.id, text)) return `"${to.title}" is not running${to.ws ? " (open its workspace once to start it)" : ""}`;
  const d = useCanvas.getState().canvases[wsId]?.doc;
  const e = !to.ws && d ? cableFor(d, me, to.id) : undefined;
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
  const { pos, wait, force, opt } = parseArgs(argv);
  const [cmd = "help", ...rest] = pos;
  const peers = await peersOf(wsId, me);
  const peer = (q: string | undefined) => findPeer(peers, q ?? "");
  const isLead = !!self.term?.lead;
  const leadOnly = () => fail(`only a Lead can use "orch ${cmd}". Ask the user to tick "Lead" in your terminal settings.`);

  switch (cmd) {
    case "help":
    case "--help":
    case "-h":
      return ok(HELP);

    case "whoami": {
      const ws = useApp.getState().workspaces.find((w) => w.id === wsId);
      const role = roleName(self.term?.roleId);
      const squad = squadOf(doc(), me);
      const extra = [role && `role ${role}`, isLead && self.term?.roleId !== "lead" && "Lead", squad && `squad "${squad.title}"`].filter(Boolean).join(", ");
      return ok(`${self.title} @ ${ws?.name ?? "?"}${extra ? ` (${extra})` : ""} (id ${me})`, { id: me, name: self.title, workspace: ws?.name, role, lead: isLead, squad: squad?.title });
    }

    case "list": {
      if (!peers.length) return ok("Nothing is wired to you. Ask the user to connect you with a cable.", []);
      const lines = peers.map((n, i) => `${i + 1}. ${n.title} — ${kindLabel(n)}`);
      return ok(lines.join("\n"), peers.map((n) => ({ id: n.id, name: n.title, kind: n.kind, workspace: n.ws })));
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
      noteActivity([me, to.id], `${self.title} → ${to.title}: ${body}`);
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
      const from = peers.find((p) => p.id === msg.from);
      if (!from) return fail(`you are no longer wired to the sender of ${id}`);
      const e = !from.ws ? cableFor(doc(), me, msg.from) : undefined;
      if (e) pulseEdges([e.id]);
      noteActivity([me, from.id], `${self.title} → ${from.title}: ${body}`);
      if (msg.waiting) {
        msg.waiting(body);
        msg.waiting = undefined;
        return ok(`replied to ${id}`);
      }
      const err = deliver(wsId, me, from, `[ORCH] reply to ${id} from "${self.title}": ${body}`, true);
      return err ? fail(err) : ok(`replied to ${id}`);
    }

    case "notes":
      return notesCmd(wsId, me, peers, rest, stdin);

    case "log": {
      const body = joinText(rest, stdin);
      if (!body) return fail("usage: orch log <text|->");
      const id = await appendDiary(wsId, me, body);
      return id ? ok("logged to the diary") : fail("could not write the diary");
    }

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
      const target = b === undefined ? (self as Peer) : peer(a);
      if (typeof target === "string") return fail(target);
      const value = (b ?? a).trim();
      if (cmd === "color" && !/^#[0-9a-f]{3}([0-9a-f]{3})?$/i.test(value)) return fail("color must be #rgb or #rrggbb");
      if (cmd === "rename" && !value) return fail("empty name");
      const ws = target.ws ?? wsId;
      const c = useCanvas.getState().canvases[ws]!;
      useCanvas.getState().commit(
        ws,
        ops.updateNodes(c.doc, [target.id], (n) =>
          cmd === "color"
            ? { ...n, color: value }
            : { ...n, title: value.slice(0, 80), ...(n.note ? { note: { ...n.note, fixedTitle: true } } : {}) },
        ),
      );
      return ok(`${cmd === "color" ? "color" : "name"} of ${target.title} set to ${value}`);
    }

    case "arrange":
      return arrange(wsId, me);

    case "recruit":
      return isLead ? recruit(wsId, me, rest, opt, stdin) : leadOnly();

    case "dismiss": {
      if (!isLead) return leadOnly();
      const target = peer(rest[0]);
      if (typeof target === "string") return fail(target);
      if (target.ws || target.term?.recruitedBy !== me) return fail(`"${target.title}" is not one of your recruits`);
      const c = useCanvas.getState().canvases[wsId]!;
      useCanvas.getState().commit(wsId, ops.removeNodes(c.doc, [target.id]));
      void appendDiary(wsId, me, `dismissed "${target.title}"`);
      return ok(`dismissed ${target.title}`);
    }

    case "role": {
      if (!isLead) return leadOnly();
      const [who, roleQ] = rest;
      if (!who || !roleQ) return fail("usage: orch role <agent> <role|none> [--prompt P]");
      const target = who === "me" ? (self as Peer) : peer(who);
      if (typeof target === "string") return fail(target);
      if (target.kind !== "terminal" || !target.term || target.ws) return fail(`"${target.title}" is not an agent terminal in this workspace`);
      let roleId: string | undefined;
      let name = "no role";
      if (roleQ !== "none") {
        const r = findRoleQ(allRoles(useApp.getState().roles), roleQ);
        if (typeof r === "string") return fail(r);
        roleId = r.id;
        name = r.name;
      }
      patchTerm(wsId, target.id, { roleId, ...(opt.prompt !== undefined ? { prompt: opt.prompt || undefined } : {}) });
      void restart(target.id);
      void appendDiary(wsId, me, `set "${target.title}" to ${name}`);
      return ok(`${target.title} is now ${name}; it is restarting with the new instructions (place and cables kept)`);
    }

    case "roles":
      return rolesCmd(isLead, rest, opt, stdin, leadOnly);

    case "squad":
    case "squads":
      return squadCmd(wsId, me, isLead, peers, rest, leadOnly);

    case "workspace":
    case "workspaces":
      return workspaceCmd(wsId, self, isLead, rest, opt);

    case "hub":
    case "hubs": {
      const app = useApp.getState();
      if (rest[0] === "new" || rest[0] === "create") {
        if (!isLead) return leadOnly();
        const name = rest.slice(1).join(" ").trim().slice(0, 60);
        if (!name) return fail("usage: orch hub new <name>");
        const prev = app.activeWorkspaceId;
        const id = app.createHub({ name, icon: "layers", color: opt.color && /^#[0-9a-f]{6}$/i.test(opt.color) ? opt.color : "#8F8F8F" });
        // Criar não muda a tela do usuário.
        if (prev) useApp.getState().setActiveWorkspace(prev);
        return ok(`created hub "${name}"`, { id });
      }
      return ok(
        app.hubs.map((h) => `${h.name} — ${app.workspaces.filter((w) => w.hubId === h.id).length} workspace(s)`).join("\n"),
        app.hubs.map((h) => ({ id: h.id, name: h.name })),
      );
    }

    case "room":
    case "rooms":
      return roomCmd(wsId, me, isLead, rest, opt);

    case "routine":
    case "routines":
      return routineCmd(wsId, isLead, peers, rest, opt, stdin);

    case "account":
    case "accounts": {
      const accs = useApp.getState().accounts ?? [];
      const { usageCounts } = await import("@/features/accounts");
      return ok(
        accs.map((a) => {
          const u = usageCounts(a.usage);
          return `${a.name} (${a.agent}) — ${u.h5}${a.limit5h ? `/${a.limit5h}` : ""} prompts in 5h, ${u.week}${a.limitWeek ? `/${a.limitWeek}` : ""} this week`;
        }).join("\n") || "no accounts (add them in Settings → Accounts)",
        accs.map(({ usage, ...a }) => ({ ...a, ...usageCounts(usage) })),
      );
    }

    case "portal":
    case "portals": {
      const portals = peers.filter((n) => n.kind === "portal" && !n.ws);
      const [sub = "list", who, url] = rest;
      if (sub === "list") return ok(portals.map((n, i) => `${i + 1}. ${n.title} — ${n.portal?.url || "(empty)"}`).join("\n") || "no wired portals", portals.map((n) => ({ id: n.id, title: n.title, url: n.portal?.url ?? "" })));
      const target = findPeer(portals, who ?? "", "portal");
      if (typeof target === "string") return fail(target);
      if (sub === "url") return ok(target.portal?.url || "(empty)");
      if (sub === "open" && url) {
        const { normalizeUrl, setPortal } = await import("@/features/PortalBody");
        setPortal(wsId, target.id, { url: normalizeUrl(url) });
        return ok(`${target.title} → ${normalizeUrl(url)}`);
      }
      return portalAuto(wsId, target, sub, rest.slice(2), stdin);
    }

    case "device":
    case "devices":
      return deviceCmd(rest);

    case "presets":
      return ok(PRESETS.map((p) => `${p.id} — ${p.label}${p.command ? ` (${p.command})` : ""}`).join("\n"), PRESETS.map((p) => ({ id: p.id, name: p.label, command: p.command })));

    case "blueprint":
    case "blueprints": {
      const bp = await import("@/features/Blueprints");
      const list = await bp.listBlueprints();
      const [sub = "list", ...name] = rest;
      if (sub === "list") return ok(list.map((x, i) => `${i + 1}. ${x.p.name} — ${x.p.doc.order.length} nodes${x.p.description ? ` · ${x.p.description}` : ""}`).join("\n") || "no blueprints (save one in the Blueprints palette)", list.map((x) => ({ name: x.p.name, nodes: x.p.doc.order.length })));
      if (sub === "apply" || sub === "place") {
        if (!isLead) return leadOnly();
        const q = name.join(" ").toLowerCase();
        const hit = list.find((x, i) => String(i + 1) === q || x.p.name.toLowerCase() === q) ?? list.find((x) => x.p.name.toLowerCase().startsWith(q));
        if (!hit || !q) return fail(`blueprint "${q}" not found. Run: orch blueprint list`);
        if (useApp.getState().activeWorkspaceId !== wsId) return fail("blueprints are placed on the open workspace; ask the user to open yours first");
        if (!(await confirmDialog(i18n.t("bp.agentApply", { agent: self.title, name: hit.p.name })))) return fail("the user declined");
        await bp.applyBlueprint(hit.p);
        return ok(`placed "${hit.p.name}"`);
      }
      return fail("usage: orch blueprint list | apply <name>");
    }

    case "debug": {
      const { diagnostics } = await import("@/features/Settings");
      return ok(diagnostics());
    }

    case "chat":
    case "history": {
      // orch chat [N] | week | since <YYYY-MM-DD> — rever as conversas do chat deste terminal.
      const { chatHistory } = await import("@/features/Chat");
      const [a, b] = rest;
      const sinceMs = a === "week" ? Date.now() - 7 * 86400_000 : a === "since" && b ? Date.parse(b) : undefined;
      if (a === "since" && !Number.isFinite(sinceMs)) return fail("usage: orch chat [N] | week | since <YYYY-MM-DD>");
      const text = await chatHistory(wsId, me, { last: Number(a) || 10, sinceMs });
      return ok(text || "(no chat history)");
    }

    case "computer": {
      const c = await import("@/computer/computer");
      const [sub = "help", ...args] = rest;
      try {
        if (sub === "apps") return ok(await c.listApps());
        if (sub === "use" && args[0]) {
          await c.useAppAs(me, self.title, args.join(" "));
          return ok(`using "${args.join(" ")}" (focused). Next: orch computer snapshot | click X Y | type TEXT | key COMBO`);
        }
        if (sub === "done") {
          c.revoke(me);
          return ok("released");
        }
        if (sub === "snapshot" || sub === "click" || sub === "double" || sub === "type" || sub === "key") {
          const text = sub === "type" ? [joinText(args, stdin)] : args;
          return ok(await c.act(me, sub, text));
        }
      } catch (e) {
        return fail(String(e instanceof Error ? e.message : e));
      }
      return fail("usage: orch computer apps | use <app> | snapshot | click X Y | double X Y | type <text|-> | key <combo> | done");
    }

    default:
      return fail(`unknown command "${cmd}". Run: orch help`);
  }
}

// ---------- portal (automação) e dispositivos ----------

const PORTAL_USAGE =
  "usage: orch portal list | open <portal> <url> | url <portal> | click <portal> <selector|x,y> | type <portal> [--selector S] <text|-> | key <portal> <Enter|Tab|…> | text <portal> | dom <portal> [selector] | eval <portal> <js|-> | console <portal> | screenshot <portal>";

async function portalAuto(wsId: Id, target: Peer, sub: string, args: string[], stdin?: string): Promise<Reply> {
  const b = await import("@/portal/browser");
  if (target.portal?.engine === "frame" || target.portal?.engine === "device") return fail(`"${target.title}" is not using the browser engine; switch it in the portal menu`);
  const id = target.id;
  const page = await b.pageFor(id, target.portal?.url || "about:blank");
  pulseEdges(Object.values(useCanvas.getState().canvases[wsId]?.doc.edges ?? {}).filter((e) => e.a === id || e.b === id).map((e) => e.id));
  try {
    switch (sub) {
      case "click": {
        const p = await b.click(id, args.join(" "));
        return ok(`clicked at ${Math.round(p.x)},${Math.round(p.y)}`);
      }
      case "type": {
        const si = args.indexOf("--selector");
        const sel = si >= 0 ? args.splice(si, 2)[1] ?? null : null;
        await b.typeText(id, sel, joinText(args, stdin));
        return ok("typed");
      }
      case "key":
        await b.pressKey(id, args[0] ?? "Enter");
        return ok("ok");
      case "text":
        return ok(String(await b.evaluate(id, "document.body.innerText.slice(0, 20000)")));
      case "dom":
        return ok(String(await b.evaluate(id, `(document.querySelector(${JSON.stringify(args[0] || "html")})?.outerHTML ?? "no match").slice(0, 30000)`)));
      case "eval":
        return ok(JSON.stringify(await b.evaluate(id, joinText(args, stdin)), null, 2) ?? "undefined");
      case "console":
        return ok(page.console.join("\n") || "(empty)");
      case "screenshot":
      case "shot":
        return ok(await b.screenshot(id));
    }
  } catch (e) {
    return fail(String(e instanceof Error ? e.message : e));
  }
  return fail(PORTAL_USAGE);
}

async function deviceCmd(rest: string[]): Promise<Reply> {
  const d = await import("@/portal/devices");
  const [sub = "list", who, ...args] = rest;
  try {
    const list = await d.listDevices();
    if (sub === "list") return ok(list.map((x, i) => `${i + 1}. ${x.name} (${x.kind}, ${x.id})`).join("\n") || "no devices (start an emulator or plug a phone with USB debugging)", list);
    if (sub === "avds") return ok((await d.listAvds()).join("\n") || "no Android emulators installed");
    if (sub === "start" && who) {
      await d.startAvd(who);
      return ok(`starting ${who}…`);
    }
    const dev = list.find((x, i) => x.id === who || String(i + 1) === who || x.name.toLowerCase().startsWith((who ?? "").toLowerCase()));
    if (!dev) return fail(`device "${who ?? ""}" not found. Run: orch device list`);
    switch (sub) {
      case "screenshot":
      case "shot":
        return ok(await d.deviceShot(dev));
      case "tap":
        await d.deviceTap(dev, Number(args[0]), Number(args[1]));
        return ok("ok");
      case "type":
        await d.deviceType(dev, args.join(" "));
        return ok("ok");
      case "key":
        if (!(args[0]! in d.ANDROID_KEYS)) return fail(`keys: ${Object.keys(d.ANDROID_KEYS).join(", ")}`);
        await d.deviceKey(dev, args[0] as keyof typeof d.ANDROID_KEYS);
        return ok("ok");
      case "open":
        await d.deviceOpen(dev, args.join(" "));
        return ok("ok");
    }
  } catch (e) {
    return fail(String(e instanceof Error ? e.message : e));
  }
  return fail("usage: orch device list | avds | start <avd> | screenshot <dev> | tap <dev> X Y | type <dev> <text> | key <dev> <back|home|recents|enter|delete> | open <dev> <url|package>");
}

// ---------- notas ----------

async function notesCmd(wsId: Id, me: Id, peers: Peer[], rest: string[], stdin?: string): Promise<Reply> {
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
  const ws = target.ws ?? wsId;
  if (!target.ws) {
    const d = useCanvas.getState().canvases[wsId]!.doc;
    const self = squadOf(d, me)?.id ?? me;
    const owner =
      edgeBetween(d, self, target.id) ??
      Object.values(d.edges ?? {}).find((e) => (e.a === self || e.b === self) && d.nodes[e.a === self ? e.b : e.a]?.binder?.pages.includes(target.id));
    if (owner) pulseEdges([owner.id]);
  }
  switch (sub) {
    case "read":
    case "cat":
      return ok(await noteText(ws, target.id));
    case "write":
    case "append": {
      if (target.note?.readOnly) return fail(`"${target.title}" is read-only`);
      const body = joinText(text, stdin);
      await loadNote(ws, target.id);
      const cur = useNotes.getState().notes[target.id]?.text ?? "";
      const next = sub === "append" ? `${cur}${cur && !cur.endsWith("\n") ? "\n" : ""}${body}\n` : body;
      setNoteText(ws, target.id, next);
      flushNotes();
      return ok(`${sub === "append" ? "appended to" : "wrote"} "${target.title}"`);
    }
    default:
      return fail(`unknown notes command "${sub}" (list, read, write, append, new)`);
  }
}

// ---------- Lead: time ----------

/** Retângulo de referência do Lead (a squad, se ele estiver dentro de uma). */
const anchorRect = (doc: CanvasDoc, id: Id) => ops.nodeRect(squadOf(doc, id) ?? doc.nodes[id]!);

function recruitsOf(doc: CanvasDoc, lead: Id): CanvasNode[] {
  return doc.order.map((id) => doc.nodes[id]!).filter((n) => n.kind === "terminal" && n.term?.recruitedBy === lead);
}

async function recruit(wsId: Id, me: Id, rest: string[], opt: Record<string, string>, stdin?: string): Promise<Reply> {
  const [roleQ, ...taskParts] = rest;
  if (!roleQ) return fail("usage: orch recruit <role> [--agent A] [--name N] [--task T] [--squad S]");
  const role = findRoleQ(allRoles(useApp.getState().roles), roleQ);
  if (typeof role === "string") return fail(role);
  const c = useCanvas.getState().canvases[wsId]!;
  const self = c.doc.nodes[me]!;
  let agent: string | null = opt.agent ? findAgentQ(opt.agent) : null;
  if (opt.agent && !agent) return fail(`unknown agent "${opt.agent}". Agents: ${PRESETS.filter((p) => p.command).map((p) => p.id).join(", ")}`);
  agent ??= roleAgent(role.id) ?? (self.term && self.term.preset !== "shell" && self.term.preset !== "custom" ? self.term.preset : "claude");
  const p = presetById(agent);
  const titles = new Set(Object.values(c.doc.nodes).map((n) => n.title.toLocaleLowerCase()));
  const wanted = opt.name?.trim().slice(0, 80) || role.name;
  let title = wanted;
  for (let i = 2; titles.has(title.toLocaleLowerCase()); i++) title = `${wanted} ${i}`;
  const task = opt.task ?? (joinText(taskParts, stdin) || undefined);

  const base = applyDefaults(ops.makeNode("terminal", { x: 0, y: 0 }, title));
  const lead = anchorRect(c.doc, me);
  const k = recruitsOf(c.doc, me).length;
  const slot = teamSlots(lead, Array.from({ length: k + 1 }, () => base))[k]!;
  const spot = isFree(c.doc, { ...slot, w: base.w, h: base.h }) ? slot : spotNear(c.doc, lead, base);
  const node: CanvasNode = {
    ...base,
    x: spot.x,
    y: spot.y,
    color: role.color,
    term: {
      preset: p.id,
      command: p.command,
      cwd: self.term?.cwd ?? "",
      env: { kind: "local", target: "" },
      fontSize: 13,
      ...terminalDefaults(),
      roleId: role.id,
      recruitedBy: me,
      ...(task ? { task } : {}),
      ...(opt.account ? { accountId: (useApp.getState().accounts ?? []).find((a) => a.agent === p.id && a.name.toLocaleLowerCase().startsWith(opt.account!.toLocaleLowerCase()))?.id } : {}),
    },
  };
  let doc = ops.addNode(c.doc, node);
  // Ligado ao Lead e às notas/binders dele (o time trabalha sobre as mesmas notas).
  const leadSelf = squadOf(doc, me)?.id ?? me;
  const notes = neighbors(doc, leadSelf).filter((id) => doc.nodes[id]?.kind === "note" || doc.nodes[id]?.kind === "binder");
  doc = connect(doc, node.id, [me, ...notes]).doc;
  let squadName = "";
  if (opt.squad) {
    const squads = doc.order.map((id) => doc.nodes[id]!).filter((n) => n.kind === "squad");
    const s = findPeer(squads, opt.squad, "squad");
    if (typeof s === "string") return fail(s);
    doc = addToSquad(doc, s.id, [node.id]);
    squadName = s.title;
  }
  useCanvas.getState().commit(wsId, doc);
  void installSkillsFor();
  void appendDiary(wsId, me, `recruited "${title}" (${role.name}, ${p.label})${task ? `: ${task}` : ""}`);

  const takesTask = ["claude", "codex", "gemini"].includes(p.command);
  const offscreen = useApp.getState().activeWorkspaceId !== wsId;
  const parts = [
    `recruited "${title}" as ${role.name} on ${p.label}`,
    `wired to you${notes.length ? ` and ${notes.length} of your note(s)` : ""}${squadName ? `, in squad "${squadName}"` : ""}`,
    task
      ? takesTask
        ? "its task was passed as the initial prompt"
        : `${p.label} takes no initial prompt: send the task with orch send "${title}" "..." once it is running`
      : `give it a task with: orch send "${title}" "..."`,
    ...(offscreen ? ["it starts when the user opens this workspace"] : []),
  ];
  return ok(`${parts.join("; ")}.`, { id: node.id, name: title, role: role.name, agent: p.id });
}

function arrange(wsId: Id, me: Id): Reply {
  const c = useCanvas.getState().canvases[wsId]!;
  const self = squadOf(c.doc, me)?.id ?? me;
  const ids = neighbors(c.doc, self).filter((id) => c.doc.order.includes(id) && !c.doc.nodes[id]?.locked);
  if (!ids.length) return ok("nothing to arrange");
  const anchor = anchorRect(c.doc, me);
  const lead = !!c.doc.nodes[me]?.term?.lead;
  // Lead: agentes em grade de 2 colunas; notas e o resto numa coluna depois da grade.
  const agents = lead ? ids.filter((id) => c.doc.nodes[id]!.kind === "terminal" || c.doc.nodes[id]!.kind === "squad") : [];
  const others = ids.filter((id) => !agents.includes(id));
  const slots = teamSlots(anchor, agents.map((id) => c.doc.nodes[id]!));
  const pos = new Map<Id, { x: number; y: number }>(agents.map((id, i) => [id, slots[i]!]));
  const right = agents.length ? Math.max(...agents.map((id, i) => slots[i]!.x + c.doc.nodes[id]!.w)) + GRID * 4 : anchor.x + anchor.w + GRID * 4;
  let y = anchor.y;
  for (const id of others) {
    pos.set(id, { x: right, y });
    y += c.doc.nodes[id]!.h + GRID * 2;
  }
  useCanvas.getState().commit(wsId, ops.updateNodes(c.doc, ids, (n) => ({ ...n, ...pos.get(n.id)! })));
  return ok(`arranged ${ids.length} node(s)`);
}

// ---------- papéis ----------

function rolesCmd(isLead: boolean, rest: string[], opt: Record<string, string>, stdin: string | undefined, leadOnly: () => Reply): Reply {
  const [sub = "list", name, ...text] = rest;
  const app = useApp.getState();
  const roles = allRoles(app.roles);
  if (sub === "list" || sub === "ls") {
    return ok(
      roles.map((r, i) => `${i + 1}. ${r.name}${isBuiltinRole(r.id) ? ` (built-in, id ${r.id})` : ""}${roleAgent(r.id) ? ` · agent ${roleAgent(r.id)}` : ""}`).join("\n"),
      roles.map((r) => ({ id: r.id, name: r.name, color: r.color, agent: roleAgent(r.id), builtin: isBuiltinRole(r.id), instructions: r.instructions })),
    );
  }
  if (!isLead) return leadOnly();
  const color = opt.color;
  if (color && !/^#[0-9a-f]{6}$/i.test(color)) return fail("color must be #rrggbb");
  const agent = opt.agent ? findAgentQ(opt.agent) : undefined;
  if (opt.agent && !agent) return fail(`unknown agent "${opt.agent}"`);
  switch (sub) {
    case "new":
    case "create": {
      if (!name) return fail("usage: orch roles new <name> [--color #hex] [--agent A] <instructions|->");
      const instructions = joinText(text, stdin);
      const r: Role = { id: newId(), name: name.slice(0, 60), color: color ?? "#3DDC97", instructions, ...(agent ? { agent } : {}) };
      app.saveRole(r);
      return ok(`created role "${r.name}"`, { id: r.id });
    }
    case "edit": {
      const r = findRoleQ(roles, name ?? "");
      if (typeof r === "string") return fail(r);
      if (isBuiltinRole(r.id)) {
        if (!agent) return fail(`"${r.name}" is built-in: only --agent can change`);
        setRoleAgent(r.id, agent);
        return ok(`"${r.name}" now prefers ${agent}`);
      }
      const instructions = joinText(text, stdin);
      app.saveRole({ ...r, ...(opt.name ? { name: opt.name.slice(0, 60) } : {}), ...(color ? { color } : {}), ...(agent ? { agent } : {}), ...(instructions ? { instructions } : {}) });
      return ok(`updated role "${opt.name ?? r.name}" (agents with it pick up the change when they restart)`);
    }
    case "remove":
    case "delete": {
      const r = findRoleQ(roles, name ?? "");
      if (typeof r === "string") return fail(r);
      if (isBuiltinRole(r.id)) return fail(`"${r.name}" is built-in and cannot be removed`);
      app.deleteRole(r.id);
      return ok(`removed role "${r.name}"`);
    }
    default:
      return fail(`unknown roles command "${sub}" (list, new, edit, remove)`);
  }
}

// ---------- squads ----------

function squadCmd(wsId: Id, me: Id, isLead: boolean, peers: Peer[], rest: string[], leadOnly: () => Reply): Reply {
  const [sub = "list", a, ...more] = rest;
  const c = useCanvas.getState().canvases[wsId]!;
  const squads = c.doc.order.map((id) => c.doc.nodes[id]!).filter((n) => n.kind === "squad");
  const mine = squadOf(c.doc, me);
  if (sub === "list" || sub === "ls") {
    if (!squads.length) return ok("No squads in this workspace.", []);
    return ok(
      squads
        .map((s, i) => `${i + 1}. ${s.title}${s.id === mine?.id ? " (yours)" : ""}: ${(s.squad?.members ?? []).map((m) => c.doc.nodes[m]?.title).join(", ")}`)
        .join("\n"),
      squads.map((s) => ({ id: s.id, name: s.title, members: s.squad?.members.map((m) => c.doc.nodes[m]?.title) })),
    );
  }
  if (!isLead) return leadOnly();
  const local = peers.filter((p) => !p.ws && p.kind === "terminal");
  const pick = (qs: string[]): CanvasNode[] | string => {
    const out: CanvasNode[] = [];
    for (const q of qs) {
      if (q === "me") {
        out.push(c.doc.nodes[me]!);
        continue;
      }
      const p = findPeer(local, q, "agent");
      if (typeof p === "string") return p;
      out.push(p);
    }
    return out;
  };
  const findSquad = (q: string | undefined) => findPeer(squads, q ?? "", "squad");
  switch (sub) {
    case "create": {
      if (!a || more.length < 2) return fail('usage: orch squad create <name> <agent> <agent...> (use "me" to join)');
      const members = pick(more);
      if (typeof members === "string") return fail(members);
      // Quem já está numa squad sai dela antes (regra: um terminal por squad).
      let doc = c.doc;
      for (const m of members) {
        const s = squadOf(doc, m.id);
        if (s) doc = removeFromSquad(doc, s.id, m.id, { x: s.x, y: s.y });
      }
      if (doc !== c.doc) useCanvas.getState().setDoc(wsId, doc);
      const id = createSquad(wsId, members.map((m) => m.id), a);
      if (!id) return fail("a squad needs 2 or more agent terminals");
      return ok(`created squad "${a}" with ${members.map((m) => m.title).join(", ")}`, { id });
    }
    case "add": {
      const s = findSquad(a);
      if (typeof s === "string") return fail(s);
      const members = pick(more);
      if (typeof members === "string") return fail(members);
      if (!members.length) return fail("usage: orch squad add <squad> <agent...>");
      useCanvas.getState().commit(wsId, addToSquad(c.doc, s.id, members.map((m) => m.id)));
      return ok(`added ${members.map((m) => m.title).join(", ")} to "${s.title}"`);
    }
    case "remove": {
      const members = pick([a ?? ""]);
      if (typeof members === "string") return fail(members);
      const m = members[0]!;
      const s = squadOf(c.doc, m.id);
      if (!s) return fail(`"${m.title}" is not in a squad`);
      useCanvas.getState().commit(wsId, removeFromSquad(c.doc, s.id, m.id, { x: s.x + s.w + GRID * 4, y: s.y }));
      return ok(`took ${m.title} out of "${s.title}"`);
    }
    case "dissolve": {
      const s = findSquad(a);
      if (typeof s === "string") return fail(s);
      useCanvas.getState().commit(wsId, dissolveSquad(c.doc, s.id));
      return ok(`dissolved "${s.title}"`);
    }
    case "rename":
    case "color": {
      const s = findSquad(a);
      if (typeof s === "string") return fail(s);
      const value = more.join(" ").trim();
      if (!value) return fail(`usage: orch squad ${sub} <squad> <value>`);
      if (sub === "color" && !/^#[0-9a-f]{3}([0-9a-f]{3})?$/i.test(value)) return fail("color must be #rgb or #rrggbb");
      useCanvas.getState().commit(wsId, ops.updateNodes(c.doc, [s.id], (n) => (sub === "color" ? { ...n, color: value } : { ...n, title: value.slice(0, 80) })));
      return ok(`${sub === "color" ? "color" : "name"} of squad "${s.title}" set to ${value}`);
    }
    default:
      return fail(`unknown squad command "${sub}" (list, create, add, remove, dissolve, rename, color)`);
  }
}

// ---------- workspaces ----------

async function workspaceCmd(wsId: Id, self: CanvasNode, isLead: boolean, rest: string[], opt: Record<string, string>): Promise<Reply> {
  const [sub = "list", ...name] = rest;
  const app = useApp.getState();
  if (sub === "list" || sub === "ls") {
    const hub = (id: Id) => app.hubs.find((h) => h.id === id)?.name ?? "?";
    return ok(
      app.workspaces.map((w, i) => `${i + 1}. ${w.name} (hub ${hub(w.hubId)})${w.id === wsId ? " — yours" : ""}`).join("\n"),
      app.workspaces.map((w) => ({ id: w.id, name: w.name, hub: hub(w.hubId), dir: w.dir })),
    );
  }
  if (sub === "move") {
    if (!isLead) return fail('only a Lead can use "orch workspace move"');
    const w = findPeer(app.workspaces.map((x) => ({ ...x, title: x.name }) as unknown as CanvasNode), name.join(" "), "workspace");
    const h = findPeer(app.hubs.map((x) => ({ ...x, title: x.name }) as unknown as CanvasNode), opt.hub ?? "", "hub");
    if (typeof w === "string") return fail(name.length ? w.replace("wired ", "") : "usage: orch workspace move <workspace> --hub <hub>");
    if (typeof h === "string") return fail(opt.hub ? h.replace("wired ", "") : "usage: orch workspace move <workspace> --hub <hub>");
    app.moveWorkspaceToHub(w.id, h.id);
    return ok(`moved "${w.title}" to hub "${h.title}"`);
  }
  if (sub !== "new" && sub !== "create") return fail(`unknown workspace command "${sub}" (list, new, move)`);
  const title = name.join(" ").trim().slice(0, 60);
  if (!title) return fail("usage: orch workspace new <name> [--dir path]");
  if (!isLead) {
    const yes = await confirmDialog(i18n.t("lead.askWorkspace", { agent: self.title, name: title }), { confirmLabel: i18n.t("common.create") });
    if (!yes) return fail("the user declined to create the workspace");
  }
  const from = app.workspaces.find((w) => w.id === wsId);
  const prev = app.activeWorkspaceId;
  const id = app.createWorkspace({ name: title, hubId: from?.hubId, dir: opt.dir ?? from?.dir ?? "" });
  // Criar não muda a tela do usuário.
  if (prev) useApp.getState().setActiveWorkspace(prev);
  return ok(`created workspace "${title}"`, { id });
}

// ---------- Branch Rooms ----------

async function roomCmd(wsId: Id, me: Id, isLead: boolean, rest: string[], opt: Record<string, string>): Promise<Reply> {
  const rooms = await import("@/code/rooms");
  const [sub = "list", ...args] = rest;
  const app = useApp.getState();
  const here = app.workspaces.find((w) => w.id === wsId);
  const parentId = here?.room?.parent ?? wsId;
  const list = rooms.roomsOf(parentId);
  const pick = (q?: string) => {
    if (!q || q === "me" || q === "this") return here?.room ? here : undefined;
    const lower = q.toLocaleLowerCase();
    return list.find((w) => w.room!.branch.toLocaleLowerCase() === lower || w.name.toLocaleLowerCase().endsWith(lower)) ?? list.find((w) => w.name.toLocaleLowerCase().includes(lower));
  };
  try {
    if (sub === "list" || sub === "ls")
      return ok(
        list.map((w, i) => `${i + 1}. ${w.name} — ${w.room!.branch} → ${w.room!.base} [${w.room!.status ?? "working"}]${w.room!.pr ? ` ${w.room!.pr}` : ""}${w.id === wsId ? " — yours" : ""}`).join("\n") || "no rooms",
        list.map((w) => ({ id: w.id, name: w.name, dir: w.dir, ...w.room })),
      );
    if (sub === "status") {
      const st = args.find((a) => ["working", "blocked", "review", "done"].includes(a));
      const w = pick(args.find((a) => a !== st));
      if (!w || !st) return fail("usage: orch room status <working|blocked|review|done> [room]  (inside a room, the room is yours)");
      rooms.setRoomStatus(w.id, st as "working");
      return ok(`${w.name}: ${st}`);
    }
    if (!isLead && !here?.room) return fail('only a Lead (or an agent inside a room) can create, land or delete rooms');
    if (sub === "create" || sub === "new") {
      const name = args.join(" ").trim();
      if (!name) return fail("usage: orch room create <name> [--copy] [--pr N]");
      const kind = rest.includes("--copy") ? "copy" : "worktree";
      const pr = Number(opt.pr || 0) || undefined;
      const id = await rooms.createRoom(parentId, name.replace(/--copy/g, "").trim(), { kind, fromPr: pr });
      const w = useApp.getState().workspaces.find((x) => x.id === id)!;
      void appendDiary(wsId, me, `created room "${w.name}"`);
      return ok(`created room "${w.name}" at ${w.dir} on branch ${w.room!.branch}`, { id, dir: w.dir, branch: w.room!.branch });
    }
    if (sub === "land") {
      const method = (["merge", "squash", "rebase", "pr"].find((m) => args.includes(m)) ?? "merge") as "merge";
      const w = pick(args.find((a) => a !== method));
      if (!w) return fail("usage: orch room land [room] [merge|squash|rebase|pr]");
      const r = await rooms.landRoom(w.id, method);
      void appendDiary(wsId, me, `landed room "${w.name}" (${method})`);
      return ok(r);
    }
    if (sub === "delete" || sub === "rm") {
      const w = pick(args[0]);
      if (!w) return fail("usage: orch room delete <room>");
      if (w.id === wsId) return fail("you cannot delete the room you are running in");
      await rooms.deleteRoom(w.id, { keepBranch: rest.includes("--keep-branch") });
      return ok(`deleted room "${w.name}"`);
    }
  } catch (e) {
    return fail(String((e as Error).message ?? e));
  }
  return fail("usage: orch room list | create <name> [--copy] [--pr N] | status <s> [room] | land [room] [merge|squash|rebase|pr] | delete <room>");
}

// ---------- rotinas ----------

async function routineCmd(wsId: Id, isLead: boolean, peers: Peer[], rest: string[], opt: Record<string, string>, stdin?: string): Promise<Reply> {
  const r = await import("@/features/Routines");
  const [sub = "list", ...args] = rest;
  const mine = (useApp.getState().routines ?? []).filter((x) => x.wsId === wsId);
  const title = (id: Id) => useCanvas.getState().canvases[wsId]?.doc.nodes[id]?.title ?? "?";
  if (sub === "list" || sub === "ls")
    return ok(
      mine.map((x, i) => `${i + 1}. ${x.name} → ${title(x.node)} every ${x.everyMin} min${x.paused ? " (paused)" : ""}`).join("\n") || "no routines",
      mine.map(({ history: _h, ...x }) => x),
    );
  if (!isLead) return fail('only a Lead can change routines');
  if (sub === "add") {
    const [who, ...words] = args;
    const every = Number(opt.every);
    const prompt = (words.join(" ") === "-" ? stdin ?? "" : words.join(" ")).trim();
    if (!who || !prompt || !(every > 0)) return fail("usage: orch routine add <agent> --every <minutes> [--name N] <prompt|->");
    const target = findPeer(peers.filter((p) => p.kind === "terminal" && !p.ws), who);
    if (typeof target === "string") return fail(target);
    r.addRoutine({ wsId, node: target.id, name: opt.name || prompt.slice(0, 30), prompt, everyMin: every });
    return ok(`routine added: "${prompt.slice(0, 60)}" to ${target.title} every ${every} min`);
  }
  const lower = args.join(" ").toLocaleLowerCase();
  const found = mine.find((x) => x.name.toLocaleLowerCase() === lower) ?? mine.find((x) => x.name.toLocaleLowerCase().startsWith(lower)) ?? mine[Number(lower) - 1];
  if (!found) return fail(`no routine "${args.join(" ")}". Run: orch routine list`);
  if (sub === "pause" || sub === "resume") {
    r.setPaused(found.id, sub === "pause");
    return ok(`${found.name}: ${sub === "pause" ? "paused" : "resumed"}`);
  }
  if (sub === "remove" || sub === "rm") {
    r.removeRoutine(found.id);
    return ok(`removed ${found.name}`);
  }
  if (sub === "run") {
    void r.runRoutine(found.id);
    return ok(`running ${found.name}`);
  }
  return fail("usage: orch routine list | add | pause | resume | run | remove");
}
