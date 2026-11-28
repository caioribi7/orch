/** Itens de menu do canvas (botão direito / duplo clique no vazio) e extras por tipo de nó. */
import { useApp } from "@/state/appStore";
import { Cable, GitFork, UsersRound, Unlink } from "lucide-react";
import { dissolve, squadSelection } from "./squadActions";
import { LINKABLE, openLinkDialog } from "./cables/links";
import { Globe2 } from "lucide-react";
import * as cables from "./cables/actions";
import { BookMarked, ClipboardPaste, Copy, FilePlus, FolderPlus, FolderOpen, Group, ImageDown, Plus, RotateCcw, Save, Stamp, Type, Ungroup } from "lucide-react";
import type { DrawConfig } from "@/core/model";
import { DRAW_COLORS, WIDTHS } from "./draw/drawStore";
import { clearDefaults, defaultsFor, setDefaultsFrom } from "./defaults";
import { exportCanvasImage } from "./exportImage";
import i18n from "@/core/i18n";
import type { CanvasNode, Id } from "@/core/model";
import { isTauri } from "@/core/storage";
import type { MenuItem } from "@/design/ui";
import { shortcutLabel } from "@/core/shortcuts";
import { useCanvas } from "@/state/canvasStore";
import { PRESETS } from "@/terminals/presets";
import { moveNoteTo } from "@/notes/noteStore";
import { patchNote } from "@/notes/NoteBody";
import { KIND_META, TOOLS } from "./kinds";
import type { Point } from "./camera";
import * as ctl from "./controller";
import { updateNodes } from "./ops";

const t = i18n.t.bind(i18n);

/** "Adicionar aqui": presets de terminal, os outros tipos, arquivos e pasta. */
export function addMenuItems(at: Point): MenuItem[] {
  const kinds = TOOLS.filter((x) => x.id !== "select" && x.id !== "hand" && x.id !== "terminal" && x.id !== "connect");
  return [
    { type: "label", label: t("canvas.menu.terminal") },
    ...PRESETS.filter((p) => p.id !== "custom").map<MenuItem>((p) => {
      const Icon = p.icon;
      return { label: p.label, icon: <Icon size={14} style={{ color: p.color }} />, onSelect: () => ctl.addTerminalPreset(p.id, at) };
    }),
    {
      label: t("canvas.menu.terminalChoose"),
      icon: (() => {
        const Icon = KIND_META.terminal.icon;
        return <Icon size={14} />;
      })(),
      shortcut: shortcutLabel("tool.terminal"),
      onSelect: () => ctl.addNodeAt("terminal", at),
    },
    { type: "label", label: t("canvas.menu.add") },
    ...kinds.map<MenuItem>((x) => {
      const Icon = KIND_META[x.id as keyof typeof KIND_META].icon;
      return { label: t(`toolbar.tools.${x.id}`), icon: <Icon size={14} />, shortcut: shortcutLabel(x.shortcut), onSelect: () => ctl.addNodeAt(x.id as Exclude<typeof x.id, "select" | "hand" | "connect">, at) };
    }),
    { label: t("canvas.kinds.binder"), icon: <BookMarked size={14} />, onSelect: () => ctl.addNodeAt("binder", at) },
    ...(isTauri
      ? ([
          { label: t("canvas.menu.addFile"), icon: <FilePlus size={14} />, onSelect: () => void ctl.pickFilesToAdd(at) },
          { label: t("canvas.menu.addFolder"), icon: <FolderPlus size={14} />, onSelect: () => void ctl.pickFolderToAdd(at) },
        ] as MenuItem[])
      : []),
  ];
}

export function canvasMenuItems(at: Point): MenuItem[] {
  return [
    ...addMenuItems(at),
    { type: "separator" },
    {
      label: t("canvas.menu.paste"),
      icon: <ClipboardPaste size={14} />,
      shortcut: isTauri ? "Ctrl+V" : undefined,
      onSelect: () => void navigator.clipboard.readText().then((text) => ctl.pasteClipboard({ text })).catch(() => {}),
    },
    { label: t("canvas.menu.selectAll"), shortcut: shortcutLabel("canvas.selectAll"), onSelect: ctl.selectAll },
    { label: t("canvas.tidy.label"), shortcut: shortcutLabel("canvas.tidy"), onSelect: ctl.tidySelection },
    { label: t("canvas.menu.zoomFit"), shortcut: shortcutLabel("canvas.zoomFit"), onSelect: ctl.zoomToFit },
    { type: "separator" },
    { label: t("exportImage.save"), icon: <ImageDown size={14} />, shortcut: shortcutLabel("canvas.exportImage"), onSelect: () => void exportCanvasImage("file") },
    { label: t("exportImage.copy"), icon: <Copy size={14} />, onSelect: () => void exportCanvasImage("clipboard") },
    { type: "separator" },
    { type: "label", label: t("cables.style") },
    ...(["rope", "circuit"] as const).map<MenuItem>((s) => ({
      label: t(`cables.${s}`),
      checked: (useApp.getState().ui.cableStyle ?? "rope") === s,
      onSelect: () => useApp.getState().setUi({ cableStyle: s }),
    })),
    {
      label: t("cables.skills"),
      checked: useApp.getState().ui.installSkills !== false,
      onSelect: () => useApp.getState().setUi({ installSkills: useApp.getState().ui.installSkills === false }),
    },
  ];
}

function commit(wsId: Id, id: Id, fn: (n: CanvasNode) => CanvasNode) {
  const c = useCanvas.getState().canvases[wsId];
  if (c) useCanvas.getState().commit(wsId, updateNodes(c.doc, [id], fn));
}

/** Extras do menu do nó: agrupar, nota (arquivo, fonte), texto (tamanho). */
export function nodeExtraItems(wsId: Id, node: CanvasNode, selection: Id[]): MenuItem[] {
  const items: MenuItem[] = [];
  const doc = useCanvas.getState().canvases[wsId]?.doc;
  if (node.kind !== "group") {
    const multi = selection.filter((id) => doc?.nodes[id]?.kind !== "group").length >= 2;
    items.push({ label: t(multi ? "shortcuts.desc.canvas.connect" : "cables.connectTo"), icon: <Cable size={14} />, shortcut: shortcutLabel("canvas.connect"), onSelect: cables.connectSelection });
  }
  if (LINKABLE.includes(node.kind) && useApp.getState().workspaces.length > 1)
    items.push({ label: t("links.menu"), icon: <Globe2 size={14} />, onSelect: () => openLinkDialog(wsId, node.id) });
  if (node.kind === "note" || node.kind === "text")
    items.push({ label: t("cables.chain"), icon: <GitFork size={14} />, shortcut: shortcutLabel("canvas.chainNote"), onSelect: cables.chainNote });
  const inGroup = !!doc && Object.values(doc.nodes).some((g) => g.group?.members.includes(node.id));
  if (selection.filter((id) => doc?.nodes[id]?.kind === "note").length >= 1 && node.kind === "note")
    items.push({ label: t("binder.putIn"), icon: <BookMarked size={14} />, shortcut: shortcutLabel("canvas.binder"), onSelect: ctl.binderSelection });
  if (node.kind === "terminal" && selection.filter((id) => doc?.nodes[id]?.kind === "terminal").length >= 2)
    items.push({ label: t("squad.create"), icon: <UsersRound size={14} />, shortcut: shortcutLabel("canvas.squad"), onSelect: squadSelection });
  if (node.kind === "squad") items.push({ label: t("squad.dissolve"), icon: <Unlink size={14} />, onSelect: () => dissolve(wsId, node.id) });
  if (selection.filter((id) => doc?.nodes[id]?.kind !== "group").length >= 2)
    items.push({ label: t("canvas.group"), icon: <Group size={14} />, shortcut: shortcutLabel("canvas.group"), onSelect: ctl.groupSelection });
  if (node.kind === "group" || inGroup)
    items.push({ label: t("canvas.ungroup"), icon: <Ungroup size={14} />, shortcut: shortcutLabel("canvas.ungroup"), onSelect: ctl.ungroupSelection });

  if (node.kind === "note" && isTauri) {
    items.push({
      label: node.note?.path ? t("notes.saveAsOther") : t("notes.saveAs"),
      icon: <Save size={14} />,
      onSelect: async () => {
        const { save } = await import("@tauri-apps/plugin-dialog");
        const path = await save({ defaultPath: `${node.title || "nota"}.md`, filters: [{ name: "Markdown", extensions: ["md", "markdown", "txt"] }] });
        if (path) await moveNoteTo(wsId, node.id, path);
      },
    });
    items.push({
      label: t("notes.openExternal"),
      icon: <FolderOpen size={14} />,
      onSelect: async () => {
        const { open } = await import("@tauri-apps/plugin-dialog");
        const path = await open({ multiple: false, filters: [{ name: "Markdown / texto", extensions: ["md", "markdown", "txt"] }] });
        if (typeof path !== "string") return;
        commit(wsId, node.id, (n) => ({ ...n, title: path.replace(/\\/g, "/").split("/").pop() ?? n.title, note: { ...n.note, path, mode: "view" } }));
      },
    });
    items.push({ type: "label", label: t("notes.fontSize") });
    for (const size of [12, 14, 16, 20]) {
      items.push({ label: `${size}px`, checked: (node.note?.fontSize ?? 14) === size, onSelect: () => patchNote(wsId, node.id, { fontSize: size }) });
    }
  }
  if (node.kind === "note") {
    items.push({ type: "label", label: t("notes.font") });
    const fonts: [string, string | undefined][] = [
      [t("notes.fonts.default"), undefined],
      [t("notes.fonts.serif"), "Georgia, 'Times New Roman', serif"],
      [t("notes.fonts.mono"), "'JetBrains Mono', ui-monospace, monospace"],
    ];
    for (const [label, family] of fonts) {
      items.push({ label, checked: (node.note?.fontFamily ?? undefined) === family, onSelect: () => patchNote(wsId, node.id, { fontFamily: family }) });
    }
    const custom = node.note?.fontFamily && !fonts.some(([, f]) => f === node.note?.fontFamily);
    items.push({
      label: custom ? `${t("notes.fonts.custom")}: ${node.note!.fontFamily}` : `${t("notes.fonts.custom")}…`,
      checked: !!custom,
      onSelect: async () => {
        const { promptDialog } = await import("@/design/ui/Dialog");
        const name = await promptDialog(t("notes.fonts.prompt"), node.note?.fontFamily ?? "");
        if (name != null) patchNote(wsId, node.id, { fontFamily: name.trim() || undefined });
      },
    });
  }
  if (node.kind === "drawing" && node.draw) {
    const d = node.draw;
    const set = (p: Partial<DrawConfig>) => commit(wsId, node.id, (n) => (n.draw ? { ...n, draw: { ...n.draw, ...p } } : n));
    items.push({ type: "label", label: t("draw.colorTitle") });
    for (const c of DRAW_COLORS) {
      items.push({ label: c.startsWith("var") ? t("draw.colorText") : c, icon: <span className="size-3 rounded-full border border-line" style={{ background: c }} />, checked: d.stroke === c, onSelect: () => set({ stroke: c }) });
    }
    if (!["pen", "line", "arrow"].includes(d.shape)) {
      items.push({ type: "label", label: t("draw.fill.title") });
      for (const f of ["none", "soft", "solid"] as const) items.push({ label: t(`draw.fill.${f}`), checked: (d.fill ?? "none") === f, onSelect: () => set({ fill: f }) });
    }
    items.push({ type: "label", label: t("draw.width") });
    for (const w of WIDTHS.filter((x) => x <= 12)) items.push({ label: `${w}px`, checked: d.width === w, onSelect: () => set({ width: w }) });
    if (d.shape === "rect") {
      items.push({ type: "label", label: t("draw.radius") });
      for (const r of [0, 8, 16, 32]) items.push({ label: `${r}px`, checked: (d.radius ?? 0) === r, onSelect: () => set({ radius: r }) });
    }
    if (d.shape === "arrow") items.push({ label: t("draw.twoWay"), checked: !!d.twoWay, onSelect: () => set({ twoWay: !d.twoWay || undefined }) });
  }
  if (node.kind === "binder") {
    items.push({ label: t("binder.newPage"), icon: <Plus size={14} />, onSelect: () => ctl.addBinderPage(wsId, node.id) });
    items.push({
      label: t("binder.uniformColors"),
      checked: node.binder?.colors === "uniform",
      onSelect: () => commit(wsId, node.id, (n) => ({ ...n, binder: { pages: [], ...n.binder, colors: n.binder?.colors === "uniform" ? undefined : "uniform" } })),
    });
  }
  if (node.kind !== "group" && node.kind !== "file" && node.kind !== "fileTree") {
    items.push({ label: t("defaults.use", { kind: t(`canvas.kinds.${node.kind}`) }), icon: <Stamp size={14} />, onSelect: () => setDefaultsFrom(node) });
    if (defaultsFor(node.kind)) items.push({ label: t("defaults.reset"), icon: <RotateCcw size={14} />, onSelect: () => clearDefaults(node.kind) });
  }
  if (node.kind === "text") {
    items.push({ type: "label", label: t("canvas.textSize") });
    for (const size of [14, 20, 28, 40, 64]) {
      items.push({
        label: `${size}px`,
        icon: <Type size={Math.min(16, 8 + size / 8)} />,
        checked: (node.text?.size ?? 20) === size,
        onSelect: () => commit(wsId, node.id, (n) => ({ ...n, text: { content: "", ...n.text, size } })),
      });
    }
    items.push({
      label: t("canvas.textBold"),
      checked: !!node.text?.bold,
      onSelect: () => commit(wsId, node.id, (n) => ({ ...n, text: { content: "", size: 20, ...n.text, bold: !n.text?.bold || undefined } })),
    });
  }
  if (items.length) items.push({ type: "separator" });
  return items;
}
