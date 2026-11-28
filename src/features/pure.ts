/**
 * Funções puras do passo 5 (testadas em features.test.ts): busca fuzzy da Command Bar,
 * captura de resposta do terminal para o chat, pílulas de colagem do Composer e limpeza de
 * Blueprints.
 */
import type { CanvasDoc, CanvasNode } from "@/core/model";

/** Minúsculas e sem acento ("Ação" → "acao"). */
export const fold = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/**
 * Pontua `text` para a busca `q` (letras em ordem, não precisam ser seguidas).
 * null = não casa. Maior = melhor: início de palavra e letras seguidas valem mais.
 */
export function fuzzyScore(q: string, text: string): number | null {
  const a = fold(q).replace(/\s+/g, "");
  const b = fold(text);
  if (!a) return 0;
  let score = 0;
  let j = 0;
  let prev = -2;
  for (const ch of a) {
    const k = b.indexOf(ch, j);
    if (k < 0) return null;
    score += 1;
    if (k === prev + 1) score += 3;
    if (k === 0 || /[\s\-_./@·]/.test(b[k - 1]!)) score += 4;
    prev = k;
    j = k + 1;
  }
  if (b.includes(fold(q).trim())) score += 10;
  return score - b.length * 0.01;
}

export function fuzzyFilter<T>(q: string, items: T[], key: (t: T) => string, limit = 50): T[] {
  if (!q.trim()) return items.slice(0, limit);
  return items
    .map((it) => ({ it, s: fuzzyScore(q, key(it)) }))
    .filter((x): x is { it: T; s: number } => x.s !== null)
    .sort((x, y) => y.s - x.s)
    .slice(0, limit)
    .map((x) => x.it);
}

const CHROME = /^[\s│┃|╭╮╰╯─━┌┐└┘├┤┬┴┼═║>›❯⏵·•✻✶✳✢*]*$/;

/**
 * Resposta do agente: linhas do buffer depois do envio, sem o eco do que o usuário digitou,
 * sem molduras vazias da TUI e sem a caixa de entrada vazia do fim.
 */
export function extractReply(lines: string[], sent: string): string {
  let out = lines.map((l) => l.replace(/\s+$/, ""));
  const first = fold(sent.split("\n")[0] ?? "").trim().slice(0, 40);
  if (first) {
    const k = out.findIndex((l) => fold(l).includes(first));
    if (k >= 0) out = out.slice(k + 1 + Math.max(0, sent.split("\n").length - 1));
  }
  // Tira a moldura da TUI no início de cada linha ("│ texto │").
  out = out.map((l) => l.replace(/^\s*[│┃]\s?/, "").replace(/\s?[│┃]\s*$/, ""));
  while (out.length && CHROME.test(out[0]!)) out.shift();
  while (out.length && CHROME.test(out[out.length - 1]!)) out.pop();
  // Tira a caixa de entrada (última linha começando com ">" e o que vier depois).
  let box = -1;
  out.forEach((l, i) => /^\s*[>›❯]\s*$/.test(l) && (box = i));
  if (box > 0) out = out.slice(0, box);
  while (out.length && CHROME.test(out[out.length - 1]!)) out.pop();
  return out.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

/** Colagem grande vira pílula (texto guardado à parte). */
export const isBigPaste = (text: string) => text.length > 800 || text.split("\n").length > 2;
export const pillToken = (n: number, text: string) => `[paste #${n} · ${text.split("\n").length} lines]`;
export function expandPills(text: string, pastes: string[]): string {
  return text.replace(/\[paste #(\d+) · \d+ lines\]/g, (m, n) => pastes[Number(n) - 1] ?? m);
}

/** Separa "a && b && c" em passos (o && dentro de aspas fica). */
export function splitChain(prompt: string): string[] {
  const out: string[] = [];
  let cur = "";
  let quote: string | null = null;
  for (let i = 0; i < prompt.length; i++) {
    const ch = prompt[i]!;
    if (quote) {
      if (ch === quote) quote = null;
    } else if (ch === '"' || ch === "'") quote = ch;
    else if (ch === "&" && prompt[i + 1] === "&") {
      out.push(cur.trim());
      cur = "";
      i++;
      continue;
    }
    cur += ch;
  }
  out.push(cur.trim());
  return out.filter(Boolean);
}

/** Rotina vencida? (`everyMin` minutos desde a última execução ou desde a criação). */
export const isDue = (r: { everyMin: number; lastRun?: number; paused?: boolean }, now: number, created = 0) =>
  !r.paused && r.everyMin > 0 && now - (r.lastRun ?? created) >= r.everyMin * 60_000;

/**
 * Blueprint: o canvas sem nada pessoal. Tira env, ids de sessão e scrollback dos terminais;
 * caminhos absolutos dentro da pasta do workspace viram relativos ("./src"), os de fora somem.
 */
export function stripDoc(doc: CanvasDoc, wsDir: string): CanvasDoc {
  const dir = wsDir.replace(/\\/g, "/").replace(/\/+$/, "");
  const relPath = (p?: string) => {
    if (!p) return p;
    const n = p.replace(/\\/g, "/");
    if (dir && (n === dir || n.startsWith(`${dir}/`))) return `.${n.slice(dir.length)}`;
    return /^([a-z]:)?\//i.test(n) ? undefined : p;
  };
  const nodes: Record<string, CanvasNode> = {};
  for (const [id, n] of Object.entries(doc.nodes)) {
    const c: CanvasNode = { ...n };
    // O conteúdo do terminal (scrollback) nunca entra no canvas; env (ssh/docker) é da máquina.
    if (c.term) c.term = { ...c.term, env: { kind: "local", target: "" }, cwd: relPath(c.term.cwd) ?? "", persist: undefined };
    if (c.file) {
      const p = relPath(c.file.path);
      if (p === undefined) delete c.file;
      else c.file = { ...c.file, path: p };
    }
    if (c.note?.path) c.note = { ...c.note, path: undefined };
    nodes[id] = c;
  }
  return { ...doc, nodes };
}

/** Volta os caminhos relativos do Blueprint para a pasta do workspace de destino. */
export function resolveDoc(doc: CanvasDoc, wsDir: string): CanvasDoc {
  const dir = wsDir.replace(/[\\/]+$/, "");
  const abs = (p: string) => (p === "." ? dir : p.startsWith("./") ? `${dir}/${p.slice(2)}` : p);
  const nodes: Record<string, CanvasNode> = {};
  for (const [id, n] of Object.entries(doc.nodes)) {
    nodes[id] = {
      ...n,
      ...(n.term ? { term: { ...n.term, cwd: n.term.cwd ? abs(n.term.cwd) : "" } } : {}),
      ...(n.file ? { file: { ...n.file, path: abs(n.file.path) } } : {}),
    };
  }
  return { ...doc, nodes };
}

/**
 * Opções que o agente ofereceu no fim da resposta ("1. Sim", "2) Não", "- [ ] A") quando há uma
 * pergunta: viram botões no chat. Devolve [] se não parecer uma pergunta com alternativas.
 */
export function choicesIn(text: string): string[] {
  if (!text.includes("?")) return [];
  const lines = text.trim().split("\n").map((l) => l.trim());
  const out: string[] = [];
  for (let i = lines.length - 1; i >= 0; i--) {
    const m = /^(?:(\d{1,2})[.)]|[-*] \[ \]|[A-Da-d][.)])\s+(.{1,120})$/.exec(lines[i]!);
    if (m) out.unshift(m[2]!.replace(/\*\*/g, ""));
    else if (out.length || lines[i] === "") {
      if (out.length) break;
    } else break;
  }
  return out.length >= 2 && out.length <= 9 ? out : [];
}

/** Caminhos de arquivo citados numa resposta (entre crases ou soltos, com extensão). */
export function filesIn(text: string): string[] {
  const found = new Set<string>();
  const re = /(?:`([^`\s]+\.[A-Za-z0-9]{1,8})`)|(?:^|\s)((?:[A-Za-z]:[\\/]|\.{0,2}\/|[\w.-]+\/)[\w./\\-]*\.[A-Za-z0-9]{1,8})(?=[\s,.;:)]|$)/gm;
  for (const m of text.matchAll(re)) {
    const p = (m[1] ?? m[2] ?? "").replace(/[.,;:]+$/, "");
    if (p && !/^https?:/.test(p) && /[\\/]/.test(p)) found.add(p);
  }
  return [...found].slice(0, 12);
}
