/** Ícone, cor padrão e passo de chegada de cada tipo de nó. */
import {
  BookMarked,
  FileImage,
  FolderTree,
  Frame,
  Globe,
  type LucideIcon,
  MousePointer2,
  Hand,
  Cable,
  PenTool,
  SquareTerminal,
  StickyNote,
  Type,
  UsersRound,
} from "lucide-react";
import type { NodeKind } from "@/core/model";
import type { Tool } from "@/state/canvasStore";

export const KIND_META: Record<NodeKind, { icon: LucideIcon; color: string; step: number }> = {
  terminal: { icon: SquareTerminal, color: "var(--orch-accent)", step: 2 },
  note: { icon: StickyNote, color: "var(--orch-attention)", step: 3 },
  text: { icon: Type, color: "var(--orch-fg-2)", step: 3 },
  drawing: { icon: PenTool, color: "#A78BFA", step: 3 },
  fileTree: { icon: FolderTree, color: "var(--orch-signal)", step: 6 },
  portal: { icon: Globe, color: "#5B8CFF", step: 7 },
  file: { icon: FileImage, color: "var(--orch-fg-2)", step: 3 },
  group: { icon: Frame, color: "var(--orch-fg-3)", step: 3 },
  binder: { icon: BookMarked, color: "#F59E6B", step: 3 },
  squad: { icon: UsersRound, color: "var(--orch-fg-2)", step: 4 },
};

export const TOOLS: { id: Tool; icon: LucideIcon; shortcut: `tool.${Tool}` }[] = [
  { id: "select", icon: MousePointer2, shortcut: "tool.select" },
  { id: "hand", icon: Hand, shortcut: "tool.hand" },
  { id: "terminal", icon: SquareTerminal, shortcut: "tool.terminal" },
  { id: "note", icon: StickyNote, shortcut: "tool.note" },
  { id: "text", icon: Type, shortcut: "tool.text" },
  { id: "fileTree", icon: FolderTree, shortcut: "tool.fileTree" },
  { id: "portal", icon: Globe, shortcut: "tool.portal" },
  { id: "drawing", icon: PenTool, shortcut: "tool.drawing" },
  { id: "connect", icon: Cable, shortcut: "tool.connect" },
];
