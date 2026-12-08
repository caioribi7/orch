/**
 * Registro central de atalhos.
 *
 * - Todo atalho do app é declarado AQUI, com um id estável ("canvas.undo").
 * - "Mod" = Ctrl no Windows/Linux e ⌘ no macOS.
 * - As telas registram só o que fazer (`handlers`), nunca a tecla. Assim, remapear um atalho
 *   (Settings → Atalhos, passo 8) é só trocar `overrides`, sem mexer em componente nenhum.
 */

export type ShortcutGroup = "app" | "workspace" | "canvas" | "terminal" | "tools";

export interface ShortcutDef {
  id: string;
  group: ShortcutGroup;
  /** Chave de i18n com a descrição (shortcuts.<id>). */
  keys: string[];
  /** Funciona mesmo com foco num campo de texto? */
  whileTyping?: boolean;
}

export const SHORTCUTS = [
  // App
  { id: "app.toggleSidebar", group: "app", keys: ["Mod+B"] },
  { id: "app.toggleTheme", group: "app", keys: ["Mod+Shift+L"] },
  { id: "app.designSystem", group: "app", keys: ["Mod+Alt+D"] },
  { id: "app.commandBar", group: "app", keys: ["Mod+P", "Mod+K"], whileTyping: true },
  { id: "app.elements", group: "app", keys: ["Mod+Alt+E"], whileTyping: true },
  { id: "app.blueprints", group: "app", keys: ["Mod+Alt+B"] },
  { id: "app.skills", group: "app", keys: ["Mod+Alt+K"] },
  { id: "app.routines", group: "app", keys: ["Mod+Alt+O"] },
  { id: "app.rooms", group: "app", keys: ["Mod+Alt+R"] },
  { id: "app.settings", group: "app", keys: ["Mod+,"] },
  { id: "app.digest", group: "app", keys: ["Mod+Shift+O"], whileTyping: true },
  { id: "workspace.export", group: "workspace", keys: ["Mod+Alt+X"] },
  { id: "workspace.import", group: "workspace", keys: ["Mod+Alt+I"] },
  // Workspaces
  { id: "workspace.new", group: "workspace", keys: ["Mod+Shift+N"] },
  { id: "workspace.next", group: "workspace", keys: ["Mod+ArrowDown", "Mod+]"] },
  { id: "workspace.prev", group: "workspace", keys: ["Mod+ArrowUp", "Mod+["] },
  ...Array.from({ length: 9 }, (_, i) => ({
    id: `workspace.goto${i + 1}`,
    group: "workspace" as const,
    keys: [`Mod+${i + 1}`],
  })),
  // Canvas
  { id: "canvas.undo", group: "canvas", keys: ["Mod+Z"] },
  { id: "canvas.redo", group: "canvas", keys: ["Mod+Shift+Z", "Mod+Y"] },
  { id: "canvas.delete", group: "canvas", keys: ["Delete", "Backspace", "Mod+W"] },
  { id: "canvas.duplicate", group: "canvas", keys: ["Mod+D"] },
  { id: "canvas.selectAll", group: "canvas", keys: ["Mod+A"] },
  { id: "canvas.group", group: "canvas", keys: ["Mod+G"] },
  { id: "canvas.ungroup", group: "canvas", keys: ["Mod+Shift+G"] },
  { id: "canvas.tidy", group: "canvas", keys: ["Mod+Shift+T"] },
  { id: "canvas.binder", group: "canvas", keys: ["Mod+Shift+B"] },
  { id: "canvas.squad", group: "canvas", keys: ["Mod+Shift+S"] },
  { id: "canvas.exportImage", group: "canvas", keys: ["Mod+Shift+E"] },
  { id: "canvas.connect", group: "canvas", keys: ["Mod+L"] },
  { id: "canvas.nextLinked", group: "canvas", keys: ["Mod+Alt+ArrowRight"] },
  { id: "canvas.prevLinked", group: "canvas", keys: ["Mod+Alt+ArrowLeft"] },
  { id: "canvas.chainNote", group: "canvas", keys: ["Mod+Alt+N"], whileTyping: true },
  { id: "canvas.deselect", group: "canvas", keys: ["Escape"] },
  { id: "canvas.zoomIn", group: "canvas", keys: ["Mod+=", "Mod+Shift+="] },
  { id: "canvas.zoomOut", group: "canvas", keys: ["Mod+-"] },
  { id: "canvas.zoomReset", group: "canvas", keys: ["Mod+Alt+0"] },
  { id: "canvas.zoomFit", group: "canvas", keys: ["Mod+0"] },
  { id: "canvas.zoomSelection", group: "canvas", keys: ["Mod+Alt+="] },
  { id: "canvas.nextNode", group: "canvas", keys: ["Mod+Tab"] },
  { id: "canvas.prevNode", group: "canvas", keys: ["Mod+Shift+Tab"] },
  { id: "canvas.bringToFront", group: "canvas", keys: ["Mod+Alt+]"] },
  { id: "canvas.sendToBack", group: "canvas", keys: ["Mod+Alt+["] },
  { id: "canvas.rename", group: "canvas", keys: ["F2"] },
  { id: "canvas.toggleMinimap", group: "canvas", keys: ["Mod+Shift+M"] },
  { id: "canvas.nudgeLeft", group: "canvas", keys: ["ArrowLeft", "Shift+ArrowLeft"] },
  { id: "canvas.nudgeRight", group: "canvas", keys: ["ArrowRight", "Shift+ArrowRight"] },
  { id: "canvas.nudgeUp", group: "canvas", keys: ["ArrowUp", "Shift+ArrowUp"] },
  { id: "canvas.nudgeDown", group: "canvas", keys: ["ArrowDown", "Shift+ArrowDown"] },
  // Terminais (funcionam com o foco dentro do terminal)
  { id: "terminal.nextAttention", group: "terminal", keys: ["Mod+Shift+A"], whileTyping: true },
  { id: "terminal.attentionList", group: "terminal", keys: ["Mod+Alt+A"], whileTyping: true },
  { id: "terminal.composer", group: "terminal", keys: ["Mod+Shift+P"], whileTyping: true },
  { id: "terminal.chat", group: "terminal", keys: ["Mod+J"], whileTyping: true },
  { id: "terminal.scrollLock", group: "terminal", keys: ["Mod+Alt+L"], whileTyping: true },
  { id: "terminal.liftNext", group: "terminal", keys: ["Mod+Tab", "Ctrl+Tab"], whileTyping: true },
  { id: "terminal.liftPrev", group: "terminal", keys: ["Mod+Shift+Tab", "Ctrl+Shift+Tab"], whileTyping: true },
  ...Array.from({ length: 9 }, (_, i) => ({
    id: `terminal.jump${i + 1}`,
    group: "terminal" as const,
    keys: [`Alt+${i + 1}`],
    whileTyping: true,
  })),
  // Ferramentas (tecla única, só quando nada está sendo digitado)
  { id: "tool.select", group: "tools", keys: ["V"] },
  { id: "tool.hand", group: "tools", keys: ["H"] },
  { id: "tool.terminal", group: "tools", keys: ["T"] },
  { id: "tool.note", group: "tools", keys: ["N"] },
  { id: "tool.text", group: "tools", keys: ["L"] },
  { id: "tool.fileTree", group: "tools", keys: ["F"] },
  { id: "tool.portal", group: "tools", keys: ["P"] },
  { id: "tool.drawing", group: "tools", keys: ["B"] },
  { id: "tool.connect", group: "tools", keys: ["C"] },
  { id: "draw.thinner", group: "tools", keys: ["["] },
  { id: "draw.thicker", group: "tools", keys: ["]"] },
] as const satisfies readonly ShortcutDef[];

export type ShortcutId = (typeof SHORTCUTS)[number]["id"];

/** Remapeamentos do usuário (persistidos no passo 8). */
let overrides: Partial<Record<ShortcutId, string[]>> = {};

export function setShortcutOverrides(next: Partial<Record<ShortcutId, string[]>>) {
  overrides = next;
}

export function keysFor(id: ShortcutId): string[] {
  return overrides[id] ?? (SHORTCUTS.find((s) => s.id === id)?.keys as string[] | undefined) ?? [];
}

export const isMac =
  typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

const CODE_KEYS: Record<string, string> = {
  BracketLeft: "[",
  BracketRight: "]",
  Equal: "=",
  Minus: "-",
  Slash: "/",
  Backslash: "\\",
  Backquote: "`",
  Comma: ",",
  Period: ".",
  Semicolon: ";",
  Quote: "'",
  NumpadAdd: "=",
  NumpadSubtract: "-",
};

/** Converte um KeyboardEvent num texto normalizado tipo "Mod+Shift+Z". */
export function eventToCombo(e: Pick<KeyboardEvent, "key" | "code" | "ctrlKey" | "metaKey" | "altKey" | "shiftKey">): string {
  let key: string;
  if (/^Digit\d$/.test(e.code)) key = e.code.slice(5);
  else if (/^Numpad\d$/.test(e.code)) key = e.code.slice(6);
  else if (CODE_KEYS[e.code]) key = CODE_KEYS[e.code]!;
  else if (e.key.length === 1) key = e.key === " " ? "Space" : e.key.toUpperCase();
  else key = e.key;

  const mod = isMac ? e.metaKey : e.ctrlKey;
  const parts: string[] = [];
  if (mod) parts.push("Mod");
  if (isMac && e.ctrlKey) parts.push("Ctrl");
  if (e.altKey) parts.push("Alt");
  if (e.shiftKey) parts.push("Shift");
  parts.push(key);
  return parts.join("+");
}

/** Texto para mostrar ao usuário (tooltips, menus). */
export function formatCombo(combo: string): string {
  if (!isMac) return combo.replace(/^Mod\b/, "Ctrl").replace(/\bArrow(Up|Down|Left|Right)/g, (_, d: string) => ({ Up: "↑", Down: "↓", Left: "←", Right: "→" })[d]!);
  return combo
    .replace("Mod+", "⌘")
    .replace("Ctrl+", "⌃")
    .replace("Alt+", "⌥")
    .replace("Shift+", "⇧")
    .replace(/Arrow(Up|Down|Left|Right)/, (_, d: string) => ({ Up: "↑", Down: "↓", Left: "←", Right: "→" })[d]!);
}

export function shortcutLabel(id: ShortcutId): string {
  const k = keysFor(id)[0];
  return k ? formatCombo(k) : "";
}

function isTypingTarget(t: EventTarget | null): boolean {
  if (!(t instanceof HTMLElement)) return false;
  return t.isContentEditable || t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT";
}

export type ShortcutHandlers = Partial<Record<ShortcutId, (e: KeyboardEvent) => void>>;

/**
 * Procura um atalho para o evento e chama o handler. Devolve true se tratou.
 * Atalhos "de tecla única" (sem Mod/Alt) nunca disparam enquanto o usuário digita.
 */
export function dispatchShortcut(e: KeyboardEvent, handlers: ShortcutHandlers): boolean {
  const combo = eventToCombo(e);
  const typing = isTypingTarget(e.target);
  for (const def of SHORTCUTS) {
    const handler = handlers[def.id];
    if (!handler) continue;
    if (!keysFor(def.id).includes(combo)) continue;
    const plain = !combo.includes("Mod+") && !combo.includes("Alt+");
    if (typing && (plain || !("whileTyping" in def && def.whileTyping))) continue;
    e.preventDefault();
    handler(e);
    return true;
  }
  return false;
}

// ---------- ações (Command Bar) ----------
// O App registra aqui os mesmos handlers dos atalhos, e a Command Bar roda qualquer um pelo id.

let actionHandlers: ShortcutHandlers = {};
export const setActionHandlers = (h: ShortcutHandlers) => {
  actionHandlers = h;
};
export const actionIds = () => (Object.keys(actionHandlers) as ShortcutId[]).filter((id) => !/\.(goto|jump)\d|nudge|^tool\.|^draw\./.test(id));
export function runAction(id: ShortcutId) {
  actionHandlers[id]?.(new KeyboardEvent("keydown"));
}
