/** Alças de redimensionar (bordas e cantos) compartilhadas pelos nós. */
import type { Handle } from "./ops";

export const HANDLES: { h: Handle; cls: string; cursor: string }[] = [
  { h: "n", cls: "top-[-4px] left-3 right-3 h-2", cursor: "ns-resize" },
  { h: "s", cls: "bottom-[-4px] left-3 right-3 h-2", cursor: "ns-resize" },
  { h: "w", cls: "left-[-4px] top-3 bottom-3 w-2", cursor: "ew-resize" },
  { h: "e", cls: "right-[-4px] top-3 bottom-3 w-2", cursor: "ew-resize" },
  { h: "nw", cls: "top-[-5px] left-[-5px] size-3", cursor: "nwse-resize" },
  { h: "se", cls: "bottom-[-5px] right-[-5px] size-3", cursor: "nwse-resize" },
  { h: "ne", cls: "top-[-5px] right-[-5px] size-3", cursor: "nesw-resize" },
  { h: "sw", cls: "bottom-[-5px] left-[-5px] size-3", cursor: "nesw-resize" },
];
