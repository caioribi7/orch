/**
 * Exportar o canvas (ou a seleção) como PNG.
 *
 * Usa html-to-image: clona a camada do mundo num SVG <foreignObject> e rasteriza. Terminais
 * desenham com WebGL, que não entra nessa captura; por isso, durante a exportação, cada terminal
 * ganha por cima uma cópia em texto das linhas visíveis.
 */
import { invoke } from "@tauri-apps/api/core";
import i18n from "@/core/i18n";
import type { Id } from "@/core/model";
import { isTauri } from "@/core/storage";
import { toast } from "@/design/ui/Toast";
import { useApp } from "@/state/appStore";
import { useCanvas } from "@/state/canvasStore";
import { visibleLines } from "@/terminals/sessions";
import { boundsOf } from "./camera";
import { nodeRect } from "./ops";

const MARGIN = 40;
/** Espaço acima dos grupos para o rótulo (fica fora da moldura). */
const GROUP_LABEL = 40;

export async function exportCanvasImage(target: "file" | "clipboard") {
  const wsId = useApp.getState().activeWorkspaceId;
  const c = wsId ? useCanvas.getState().canvases[wsId] : undefined;
  const world = document.querySelector<HTMLElement>("[data-canvas-world]");
  if (!wsId || !c || !world) return;
  const ids = c.selection.length ? c.selection.filter((id) => c.doc.order.includes(id)) : c.doc.order;
  if (!ids.length) return toast(i18n.t("exportImage.empty"));
  const rects = ids.map((id) => {
    const n = c.doc.nodes[id]!;
    const r = nodeRect(n);
    return n.kind === "group" ? { ...r, y: r.y - GROUP_LABEL, h: r.h + GROUP_LABEL } : r;
  });
  const b = boundsOf(rects)!;
  const box = { x: b.x - MARGIN, y: b.y - MARGIN, w: b.w + MARGIN * 2, h: b.h + MARGIN * 2 };
  const keep = new Set<Id>(ids);
  // Uma imagem com até ~8000 px de lado; acima disso reduz a densidade.
  const pixelRatio = Math.max(0.5, Math.min(2, 8000 / Math.max(box.w, box.h)));

  const snaps = addTerminalSnapshots(ids);
  try {
    const { toBlob } = await import("html-to-image");
    const bg = getComputedStyle(document.documentElement).getPropertyValue("--orch-canvas").trim() || "#0b0d10";
    const blob = await toBlob(world, {
      width: box.w,
      height: box.h,
      pixelRatio,
      backgroundColor: bg,
      style: { transform: `translate(${-box.x}px, ${-box.y}px)`, transformOrigin: "0 0" },
      filter: (el) => {
        if (!(el instanceof HTMLElement)) return true;
        if (el.dataset.node && !keep.has(el.dataset.node)) return false;
        // xterm (canvas WebGL + camadas auxiliares) sai; a cópia em texto fica.
        if (el.classList.contains("xterm")) return false;
        return true;
      },
    });
    if (!blob) throw new Error("vazio");

    if (target === "clipboard") {
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
      toast(i18n.t("exportImage.copied"));
      return;
    }
    const name = `${(useApp.getState().workspaces.find((w) => w.id === wsId)?.name ?? "canvas").replace(/[\\/:*?"<>|]+/g, "-")}.png`;
    if (isTauri) {
      const { save } = await import("@tauri-apps/plugin-dialog");
      const path = await save({ defaultPath: name, filters: [{ name: "PNG", extensions: ["png"] }] });
      if (!path) return;
      const base64 = await blobToBase64(blob);
      await invoke("fs_write_export", { path: /\.png$/i.test(path) ? path : `${path}.png`, base64 });
      toast(i18n.t("exportImage.saved"));
    } else {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    }
  } catch (e) {
    toast(i18n.t("exportImage.failed", { error: String(e) }));
  } finally {
    for (const el of snaps) el.remove();
  }
}

/** Põe um <pre> com o texto visível sobre cada terminal exportado; devolve os elementos para remover. */
function addTerminalSnapshots(ids: Id[]): HTMLElement[] {
  const out: HTMLElement[] = [];
  for (const id of ids) {
    const snap = visibleLines(id);
    const host = document.querySelector<HTMLElement>(`[data-term-id="${id}"]`);
    const screen = host?.querySelector<HTMLElement>(".xterm-screen");
    if (!snap || !host || !screen) continue;
    // Mesma área e fonte da tela do xterm. offsetLeft/Top ignoram o zoom da câmera (transform).
    let left = 0;
    let top = 0;
    for (let el: HTMLElement | null = screen; el && el !== host; el = el.offsetParent as HTMLElement | null) {
      left += el.offsetLeft;
      top += el.offsetTop;
    }
    const pre = document.createElement("pre");
    pre.dataset.exportSnapshot = "";
    pre.textContent = snap.lines.join("\n");
    Object.assign(pre.style, {
      position: "absolute",
      left: `${left}px`,
      top: `${top}px`,
      width: `${screen.offsetWidth}px`,
      height: `${screen.offsetHeight}px`,
      margin: "0",
      overflow: "hidden",
      whiteSpace: "pre",
      fontFamily: snap.fontFamily,
      fontSize: `${snap.fontSize}px`,
      lineHeight: `${screen.offsetHeight / Math.max(1, snap.lines.length)}px`,
      color: snap.foreground ?? getComputedStyle(host).color,
      background: snap.background ?? "transparent",
    });
    if (getComputedStyle(host).position === "static") host.style.position = "relative";
    host.appendChild(pre);
    out.push(pre);
  }
  return out;
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(",")[1] ?? "");
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}
