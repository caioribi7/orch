/**
 * O canvas infinito de um workspace.
 *
 * Estrutura:
 *   <viewport>   recebe todos os eventos de ponteiro/roda; desenha a grade via CSS
 *     <world>    UM elemento com transform translate+scale (a câmera)
 *       nós      posicionados em coordenadas de mundo
 *     overlays   caixa de seleção, prévia de inserção, guias de snap (em coordenadas de tela)
 *
 * Gestos (máquina de estados em `gesture.current`):
 *   pan     botão do meio, espaço+arrastar, ferramenta Mão, botão direito arrastando
 *   box     arrastar no vazio com a ferramenta Seleção
 *   insert  arrastar no vazio com uma ferramenta de nó (define tamanho e posição)
 *   move    arrastar pelo header (Alt duplica; Ctrl/⌘ liga o snap magnético)
 *   resize  arrastar uma alça
 *   draw    ferramenta Desenho: pincel, linha/seta ou forma (com prévia ao vivo)
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ArrowDownToLine, ArrowUpToLine, ClipboardCopy, Copy, Lock, PencilLine, Scissors, Trash2 } from "lucide-react";
import type { CanvasDoc, CanvasNode, Id, Workspace } from "@/core/model";
import { edgeSpeed, isZoomWheel } from "./wheel";
import { useApp } from "@/state/appStore";
import { useCanvas } from "@/state/canvasStore";
import { loadCanvas } from "@/state/persist";
import { openMenu, type MenuItem } from "@/design/ui";
import { shortcutLabel } from "@/core/shortcuts";
import { type Point, type Rect, intersects, rectFromPoints, screenToWorld, zoomAt, panBy } from "./camera";
import * as ops from "./ops";
import { type Guide, magneticSnap } from "./snap";
import * as ctl from "./controller";
import { GesturesContext, type NodeGestures, NodeLayer } from "./NodeView";
import { terminalMenuItems } from "@/terminals/menu";
import { canvasMenuItems, addMenuItems, nodeExtraItems } from "./menus";
import { addToBinder, binderAt, expandGroups } from "./organize";
import { addToSquad, squadAt } from "./squads";
import { DrawPalette } from "./draw/DrawPalette";
import { DrawShape } from "./draw/DrawShape";
import { buildDrawing } from "./draw/build";
import { styleFor, useDraw } from "./draw/drawStore";
import type { Pt } from "./draw/geometry";
import { dropPaths } from "@/terminals/sessions";
import { SelectionBar } from "./SelectionBar";
import { Minimap } from "./Minimap";
import { ZoomControls } from "./ZoomControls";
import { CableLayer } from "./cables/CableLayer";
import { ConnectionsPopover } from "./cables/ConnectionsPopover";
import { connectNodes } from "./cables/actions";
import { cablePolylines } from "./cables/cableStore";
import { tieEdges } from "./cables/edges";
import { anchorOn, crossing } from "./cables/physics";

/** Copiar/Recortar pelo menu: mesmo formato do Ctrl+C (JSON de nós do ORCH). */
function copyToClipboard(cut: boolean) {
  const json = ctl.copySelection(cut);
  if (json) void navigator.clipboard.writeText(json).catch(() => {});
}

type Gesture =
  | { kind: "pan"; start: Point; cam0: { x: number; y: number }; moved: boolean; button: number }
  | { kind: "box"; start: Point; base: Id[] }
  | { kind: "insert"; start: Point }
  | { kind: "move"; start: Point; ids: Id[]; origin: CanvasDoc; before: CanvasDoc }
  | { kind: "resize"; start: Point; id: Id; handle: ops.Handle; origin: Rect; before: CanvasDoc }
  | { kind: "draw"; points: Pt[] }
  | { kind: "connect"; from: Id }
  | { kind: "tie"; start: Point; end: Point };

const DRAG_THRESHOLD = 4;

export function CanvasView({ ws }: { ws: Workspace }) {
  const wsId = ws.id;
  const { t } = useTranslation();
  const canvas = useCanvas((s) => s.canvases[wsId]);
  const tool = useCanvas((s) => s.tool);
  const viewportRef = useRef<HTMLDivElement>(null);
  const gesture = useRef<Gesture | null>(null);
  const lastMove = useRef<React.PointerEvent | PointerEvent | null>(null);
  const moveRef = useRef<(e: React.PointerEvent | PointerEvent) => void>(() => {});
  const spaceDown = useRef(false);
  const [spaceHeld, setSpaceHeld] = useState(false);
  const [panning, setPanning] = useState(false);
  const [overlay, setOverlay] = useState<{
    box?: Rect;
    insert?: Rect;
    guides?: Guide[];
    dropBinder?: Rect;
    /** Linha em coordenadas de mundo (cabo sendo criado ou traço do cable tie). */
    line?: { a: Point; b: Point; tie?: boolean };
    target?: Rect;
  }>({});
  const [draft, setDraft] = useState<CanvasNode | null>(null);

  useEffect(() => {
    void loadCanvas(wsId);
  }, [wsId]);

  // Tamanho do viewport (para zoom centralizado, enquadrar e minimapa)
  const [size, setSize] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const r = el.getBoundingClientRect();
      ctl.viewport.w = r.width;
      ctl.viewport.h = r.height;
      setSize({ w: r.width, h: r.height });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [canvas !== undefined]); // eslint-disable-line react-hooks/exhaustive-deps

  // Espaço segurado = modo pan temporário
  useEffect(() => {
    const typing = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      return !!el && (el.isContentEditable || el.tagName === "INPUT" || el.tagName === "TEXTAREA");
    };
    const down = (e: KeyboardEvent) => {
      if (e.code === "Space" && !typing(e) && !e.repeat) {
        spaceDown.current = true;
        setSpaceHeld(true);
        e.preventDefault();
      }
    };
    const up = (e: KeyboardEvent) => {
      if (e.code === "Space") {
        spaceDown.current = false;
        setSpaceHeld(false);
      }
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, []);

  // Copiar / recortar / colar nós. Só quando o foco não está num campo de texto ou terminal.
  useEffect(() => {
    const editable = (el: EventTarget | null) => {
      const x = el as HTMLElement | null;
      return !!x && (x.isContentEditable || x.tagName === "INPUT" || x.tagName === "TEXTAREA" || !!x.closest?.("[contenteditable=true], .cm-editor"));
    };
    const blocked = (e: Event) => editable(e.target) || !!document.querySelector("[role=dialog]") || !!window.getSelection()?.toString();
    const onCopy = (e: ClipboardEvent) => {
      if (blocked(e)) return;
      const json = ctl.copySelection(e.type === "cut");
      if (!json) return;
      e.preventDefault();
      e.clipboardData?.setData("text/plain", json);
    };
    const onPaste = (e: ClipboardEvent) => {
      if (blocked(e)) return;
      const text = e.clipboardData?.getData("text/plain") ?? "";
      const image = Array.from(e.clipboardData?.files ?? []).find((f) => f.type.startsWith("image/"));
      if (!text && !image) return;
      e.preventDefault();
      void ctl.pasteClipboard({ text, image });
    };
    document.addEventListener("copy", onCopy);
    document.addEventListener("cut", onCopy);
    document.addEventListener("paste", onPaste);
    return () => {
      document.removeEventListener("copy", onCopy);
      document.removeEventListener("cut", onCopy);
      document.removeEventListener("paste", onPaste);
    };
  }, []);

  const local = useCallback((e: { clientX: number; clientY: number }): Point => {
    const r = viewportRef.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }, []);

  const get = useCallback(() => useCanvas.getState().canvases[wsId], [wsId]);

  // Roda do mouse / trackpad. Precisa ser listener nativo para poder chamar preventDefault.
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      // Rolar dentro de conteúdo rolável de um nó (passos futuros) não move o canvas.
      // Ctrl/⌘/Alt+roda continua dando zoom no canvas.
      const zoomKey = isZoomWheel(e, useApp.getState().ui.zoomModifier);
      if (!zoomKey && (e.target as HTMLElement).closest("[data-scrollable]")) return;
      e.preventDefault();
      const c = get();
      if (!c) return;
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1;
      const dx = e.deltaX * unit;
      const dy = e.deltaY * unit;
      if (zoomKey) {
        // Pinça no trackpad chega como ctrl+wheel com deltas pequenos: sensibilidade maior.
        const k = e.ctrlKey && Math.abs(dy) < 40 ? 0.012 : 0.0018;
        useCanvas.getState().setCamera(wsId, zoomAt(c.camera, local(e), c.camera.zoom * Math.exp(-dy * k)));
      } else if (e.shiftKey && dx === 0) {
        useCanvas.getState().setCamera(wsId, panBy(c.camera, -dy, 0));
      } else {
        useCanvas.getState().setCamera(wsId, panBy(c.camera, -dx, -dy));
      }
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [wsId, get, local, canvas !== undefined]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---------- gestos que começam num nó ----------
  const gestures = useMemo<NodeGestures>(() => {
    const begin = (e: React.PointerEvent) => {
      e.stopPropagation();
      viewportRef.current?.setPointerCapture(e.pointerId);
    };
    return {
      selectOnly(e, id) {
        if (spaceDown.current || useCanvas.getState().tool === "hand") return; // deixa o pan acontecer
        e.stopPropagation();
        const c = get();
        if (!c) return;
        if (e.shiftKey) {
          const sel = c.selection.includes(id) ? c.selection.filter((x) => x !== id) : [...c.selection, id];
          useCanvas.getState().setSelection(wsId, sel);
        } else if (!c.selection.includes(id)) {
          useCanvas.getState().setSelection(wsId, [id]);
        }
      },
      startMove(e, id) {
        if (spaceDown.current || useCanvas.getState().tool === "hand") return;
        const c = get();
        if (!c) return;
        begin(e);
        let sel = c.selection;
        if (e.shiftKey) {
          // Shift+clique no header só alterna a seleção, sem arrastar
          sel = sel.includes(id) ? sel.filter((x) => x !== id) : [...sel, id];
          useCanvas.getState().setSelection(wsId, sel);
          return;
        }
        if (!sel.includes(id)) sel = [id];
        const before = c.doc;
        let origin = c.doc;
        // Alt+arrastar = duplicar e arrastar as cópias
        if (e.altKey) {
          const r = ops.duplicate(c.doc, sel, 0);
          origin = r.doc;
          sel = r.ids;
          useCanvas.getState().setDoc(wsId, origin);
        }
        useCanvas.getState().setSelection(wsId, sel);
        const movable = expandGroups(origin, sel).filter((x) => !origin.nodes[x]?.locked && origin.nodes[x]?.kind !== "group");
        gesture.current = { kind: "move", start: screenToWorld(c.camera, local(e)), ids: movable, origin, before };
      },
      startResize(e, id, handle) {
        const c = get();
        const n = c?.doc.nodes[id];
        if (!c || !n) return;
        begin(e);
        gesture.current = {
          kind: "resize",
          start: screenToWorld(c.camera, local(e)),
          id,
          handle,
          origin: ops.nodeRect(n),
          before: c.doc,
        };
      },
      openNodeMenu(e, id) {
        e.preventDefault();
        e.stopPropagation();
        const c = get();
        if (!c) return;
        if (!c.selection.includes(id)) useCanvas.getState().setSelection(wsId, [id]);
        const locked = !!c.doc.nodes[id]?.locked;
        const node = c.doc.nodes[id];
        const items: MenuItem[] = [
          ...(node ? terminalMenuItems(wsId, node) : []),
          ...(node ? nodeExtraItems(wsId, node, useCanvas.getState().canvases[wsId]?.selection ?? []) : []),
          { label: t("common.rename"), icon: <PencilLine size={14} />, shortcut: shortcutLabel("canvas.rename"), onSelect: () => void ctl.renameNode(id) },
          { label: t("common.duplicate"), icon: <Copy size={14} />, shortcut: shortcutLabel("canvas.duplicate"), onSelect: ctl.duplicateSelection },
          { label: t("canvas.menu.copy"), icon: <ClipboardCopy size={14} />, shortcut: "Ctrl+C", onSelect: () => copyToClipboard(false) },
          { label: t("canvas.menu.cut"), icon: <Scissors size={14} />, shortcut: "Ctrl+X", onSelect: () => copyToClipboard(true) },
          { type: "separator" },
          { label: t("canvas.menu.bringToFront"), icon: <ArrowUpToLine size={14} />, shortcut: shortcutLabel("canvas.bringToFront"), onSelect: ctl.bringToFront },
          { label: t("canvas.menu.sendToBack"), icon: <ArrowDownToLine size={14} />, shortcut: shortcutLabel("canvas.sendToBack"), onSelect: ctl.sendToBack },
          { label: locked ? t("canvas.menu.unlock") : t("canvas.menu.lock"), icon: <Lock size={14} />, onSelect: () => ctl.toggleLock() },
          { type: "separator" },
          { label: t("common.delete"), icon: <Trash2 size={14} />, danger: true, shortcut: shortcutLabel("canvas.delete"), onSelect: ctl.deleteSelection },
        ];
        openMenu({ x: e.clientX, y: e.clientY, items });
      },
    };
  }, [wsId, get, local, t]);

  // Ferramenta Conectar: arrastar de um nó (qualquer parte dele) até outro.
  const onPointerDownCapture = (e: React.PointerEvent) => {
    if (tool !== "connect" || e.button !== 0 || spaceDown.current) return;
    const el = (e.target as HTMLElement).closest?.("[data-node]") as HTMLElement | null;
    const from = el?.dataset.node;
    if (!from) return;
    e.stopPropagation();
    e.preventDefault();
    viewportRef.current!.setPointerCapture(e.pointerId);
    gesture.current = { kind: "connect", from };
  };

  const nodeUnder = (e: { clientX: number; clientY: number }, skip: Id): Id | undefined => {
    for (const el of document.elementsFromPoint(e.clientX, e.clientY)) {
      const id = (el as HTMLElement).closest?.("[data-node]")?.getAttribute("data-node");
      if (id && id !== skip) return id;
    }
    return undefined;
  };

  // ---------- gestos que começam no fundo ----------
  const onPointerDown = (e: React.PointerEvent) => {
    const c = get();
    if (!c) return;
    const p = local(e);
    // Botão direito em cima de um nó abre o menu do nó (onContextMenu), não faz pan.
    if (e.button === 2 && (e.target as HTMLElement).closest("[data-node]")) return;
    const panTrigger = e.button === 1 || e.button === 2 || (e.button === 0 && (spaceDown.current || tool === "hand"));
    if (panTrigger) {
      e.preventDefault();
      viewportRef.current!.setPointerCapture(e.pointerId);
      gesture.current = { kind: "pan", start: p, cam0: { x: c.camera.x, y: c.camera.y }, moved: false, button: e.button };
      setPanning(true);
      return;
    }
    if (e.button !== 0) return;
    viewportRef.current!.focus({ preventScroll: true });
    viewportRef.current!.setPointerCapture(e.pointerId);
    const w = screenToWorld(c.camera, p);
    if (tool === "select" && e.altKey) {
      // Alt + traço curto por cima de cordas = cable tie
      gesture.current = { kind: "tie", start: w, end: w };
    } else if (tool === "select") {
      gesture.current = { kind: "box", start: w, base: e.shiftKey ? c.selection : [] };
      if (!e.shiftKey) useCanvas.getState().setSelection(wsId, []);
    } else if (tool === "drawing") {
      gesture.current = { kind: "draw", points: [{ ...w, p: e.pointerType === "pen" ? e.pressure || 0.5 : 0.5 }] };
      useCanvas.getState().setSelection(wsId, []);
    } else if (tool === "connect") {
      useCanvas.getState().setSelection(wsId, []);
    } else {
      gesture.current = { kind: "insert", start: w };
    }
  };

  const onPointerMove = (e: React.PointerEvent | PointerEvent) => {
    lastMove.current = e;
    const p = local(e);
    ctl.pointer.x = p.x;
    ctl.pointer.y = p.y;
    ctl.pointer.inside = true;
    ctl.pointer.moved = true;
    const g = gesture.current;
    const c = get();
    if (!g || !c) return;
    const w = screenToWorld(c.camera, p);
    switch (g.kind) {
      case "pan": {
        const dx = p.x - g.start.x;
        const dy = p.y - g.start.y;
        if (!g.moved && Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
        g.moved = true;
        useCanvas.getState().setCamera(wsId, { ...c.camera, x: g.cam0.x + dx, y: g.cam0.y + dy });
        return;
      }
      case "box": {
        const r = rectFromPoints(g.start, w);
        const hit = c.doc.order.filter((id) => {
          const n = c.doc.nodes[id];
          return n && intersects(r, ops.nodeRect(n));
        });
        useCanvas.getState().setSelection(wsId, [...new Set([...g.base, ...hit])]);
        setOverlay({ box: r });
        return;
      }
      case "insert":
        setOverlay({ insert: rectFromPoints(g.start, w) });
        return;
      case "connect": {
        const src = c.doc.nodes[g.from];
        if (!src) return;
        const tid = nodeUnder(e, g.from);
        const target = tid ? c.doc.nodes[tid] : undefined;
        setOverlay({ line: { a: anchorOn(ops.nodeRect(src), w), b: w }, ...(target ? { target: ops.nodeRect(target) } : {}) });
        return;
      }
      case "tie":
        g.end = w;
        setOverlay({ line: { a: g.start, b: w, tie: true } });
        return;
      case "draw": {
        const shape = useDraw.getState().shape;
        const pen = e.pointerType === "pen";
        if (shape === "pen") {
          const native = "nativeEvent" in e ? e.nativeEvent : e;
          const evs = native.getCoalescedEvents?.() ?? [];
          const list = evs.length ? evs : [native];
          for (const ev of list) {
            const q = screenToWorld(c.camera, local(ev));
            const last = g.points[g.points.length - 1]!;
            if (Math.hypot(q.x - last.x, q.y - last.y) * c.camera.zoom < 1.5) continue;
            g.points.push({ ...q, p: pen ? ev.pressure || 0.5 : 0.5 });
          }
        } else {
          g.points = [g.points[0]!, { ...w, p: 0.5 }];
        }
        setDraft(buildDrawing(shape, styleFor(shape), g.points, { smart: false, square: e.shiftKey, title: "" }));
        return;
      }
      case "move": {
        let dx = w.x - g.start.x;
        let dy = w.y - g.start.y;
        const magnetic = e.ctrlKey || e.metaKey;
        let guides: Guide[] = [];
        if (magnetic && g.ids.length) {
          const moving = ops.nodeRect(g.origin.nodes[g.ids[0]!]!);
          const group = g.ids.map((id) => ops.nodeRect(g.origin.nodes[id]!));
          const b = group.reduce((a, r) => ({
            x: Math.min(a.x, r.x),
            y: Math.min(a.y, r.y),
            w: Math.max(a.x + a.w, r.x + r.w) - Math.min(a.x, r.x),
            h: Math.max(a.y + a.h, r.y + r.h) - Math.min(a.y, r.y),
          }), moving);
          const others = g.origin.order
            .filter((id) => !g.ids.includes(id))
            .map((id) => ops.nodeRect(g.origin.nodes[id]!));
          const m = magneticSnap({ ...b, x: b.x + dx, y: b.y + dy }, others, 10 / c.camera.zoom);
          dx += m.dx;
          dy += m.dy;
          guides = m.guides;
        }
        useCanvas.getState().setDoc(wsId, ops.moveFrom(c.doc, g.origin, g.ids, dx, dy, !magnetic));
        // Arrastando notas por cima de um binder: destaca o binder (soltar = vira página).
        const target = g.ids.some((id) => g.origin.nodes[id]?.kind === "note")
          ? binderAt(c.doc, w, g.ids)
          : g.ids.some((id) => g.origin.nodes[id]?.kind === "terminal")
            ? squadAt(c.doc, w, g.ids)
            : undefined;
        setOverlay({ ...(guides.length ? { guides } : {}), ...(target ? { dropBinder: ops.nodeRect(target) } : {}) });
        return;
      }
      case "resize": {
        const small = c.doc.nodes[g.id]?.kind === "drawing" ? { w: 16, h: 16 } : undefined;
        const r = ops.resizeRect(g.origin, g.handle, w.x - g.start.x, w.y - g.start.y, !e.altKey && !small, small);
        useCanvas.getState().setDoc(wsId, ops.updateNodes(c.doc, [g.id], (n) => ({ ...n, ...r })));
        return;
      }
    }
  };

  useEffect(() => {
    moveRef.current = onPointerMove;
  });

  // Auto-scroll: arrastando nós (ou a caixa de seleção) perto da borda, a câmera anda sozinha.
  useEffect(() => {
    let raf = 0;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const g = gesture.current;
      const e = lastMove.current;
      const el = viewportRef.current;
      const c = get();
      if (!g || (g.kind !== "move" && g.kind !== "box") || !e || !el || !c) return;
      const r = el.getBoundingClientRect();
      const vx = edgeSpeed(e.clientX - r.left, r.width);
      const vy = edgeSpeed(e.clientY - r.top, r.height);
      if (!vx && !vy) return;
      useCanvas.getState().setCamera(wsId, panBy(c.camera, vx, vy));
      moveRef.current(e);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [wsId, get]);

  const onPointerUp = (e: React.PointerEvent) => {
    const g = gesture.current;
    gesture.current = null;
    setOverlay({});
    setPanning(false);
    const c = get();
    if (!g || !c) return;
    if (viewportRef.current?.hasPointerCapture(e.pointerId)) viewportRef.current.releasePointerCapture(e.pointerId);
    switch (g.kind) {
      case "pan":
        if (g.button === 2 && !g.moved) openCanvasMenu(e);
        return;
      case "insert": {
        const w = screenToWorld(c.camera, local(e));
        const r = rectFromPoints(g.start, w);
        const kind = tool as Exclude<typeof tool, "select" | "hand" | "connect">;
        const small = r.w * c.camera.zoom < 12 && r.h * c.camera.zoom < 12;
        const node = ops.makeNode(kind, small ? { x: g.start.x, y: g.start.y } : r, ctl.defaultTitle(kind, c.doc));
        if (kind === "text") node.text = { content: "", size: 20 };
        useCanvas.getState().commit(wsId, ops.addNode(c.doc, node));
        useCanvas.getState().setSelection(wsId, [node.id]);
        useCanvas.getState().setTool("select");
        return;
      }
      case "connect": {
        const to = nodeUnder(e, g.from);
        if (to) connectNodes(wsId, g.from, [to]);
        return;
      }
      case "tie": {
        const hits: { id: Id; at: Point }[] = [];
        for (const id of Object.keys(c.doc.edges ?? {})) {
          const line = cablePolylines.get(id);
          const at = line && crossing(g.start, g.end, line);
          if (at) hits.push({ id, at });
        }
        if (hits.length >= 2) {
          const at = { x: hits.reduce((s, h) => s + h.at.x, 0) / hits.length, y: hits.reduce((s, h) => s + h.at.y, 0) / hits.length };
          useCanvas.getState().commit(wsId, tieEdges(c.doc, hits.map((h) => h.id), at));
        }
        return;
      }
      case "draw": {
        setDraft(null);
        const shape = useDraw.getState().shape;
        const node = buildDrawing(shape, styleFor(shape), g.points, {
          smart: useDraw.getState().smart,
          square: e.shiftKey,
          title: ctl.defaultTitle("drawing", c.doc),
        });
        if (!node) return;
        useCanvas.getState().commit(wsId, ops.addNode(c.doc, node));
        useCanvas.getState().setSelection(wsId, [node.id]);
        return;
      }
      case "move": {
        if (c.doc === g.before) return;
        const w = screenToWorld(c.camera, local(e));
        // Nó de arquivo solto em cima de um terminal: manda o caminho ao agente e volta ao lugar.
        const only = g.ids.length === 1 ? c.doc.nodes[g.ids[0]!] : undefined;
        if (only?.kind === "file" && only.file) {
          const host = document.elementsFromPoint(e.clientX, e.clientY).find((el) => (el as HTMLElement).dataset?.termId) as HTMLElement | undefined;
          if (host?.dataset.termId) {
            useCanvas.getState().setDoc(wsId, g.before);
            void dropPaths(host.dataset.termId, [only.file.path]);
            return;
          }
        }
        // Notas soltas em cima de um binder viram páginas.
        const notes = g.ids.filter((id) => c.doc.nodes[id]?.kind === "note");
        const target = notes.length ? binderAt(c.doc, w, g.ids) : undefined;
        if (target) {
          useCanvas.getState().commit(wsId, addToBinder(c.doc, target.id, notes), g.before);
          useCanvas.getState().setSelection(wsId, [target.id]);
          return;
        }
        // Terminais soltos em cima de uma squad viram membros.
        const terms = g.ids.filter((id) => c.doc.nodes[id]?.kind === "terminal");
        const squad = terms.length ? squadAt(c.doc, w, g.ids) : undefined;
        if (squad) {
          useCanvas.getState().commit(wsId, addToSquad(c.doc, squad.id, terms), g.before);
          useCanvas.getState().setSelection(wsId, [squad.id]);
          return;
        }
        useCanvas.getState().commit(wsId, c.doc, g.before);
        return;
      }
      case "resize":
        if (c.doc !== g.before) useCanvas.getState().commit(wsId, c.doc, g.before);
        return;
    }
  };

  const openCanvasMenu = (e: { clientX: number; clientY: number }) => {
    openMenu({ x: e.clientX, y: e.clientY, items: canvasMenuItems(local(e)) });
  };

  if (!canvas) return <div className="flex-1 bg-canvas" />;

  const { camera } = canvas;
  const bgStyle = gridStyle(ws.background, camera);
  const cursor =
    panning ? "grabbing" : spaceHeld || tool === "hand" ? "grab" : tool === "select" ? "default" : "crosshair";
  const toScreen = (r: Rect) => ({
    left: r.x * camera.zoom + camera.x,
    top: r.y * camera.zoom + camera.y,
    width: r.w * camera.zoom,
    height: r.h * camera.zoom,
  });

  return (
    <GesturesContext.Provider value={gestures}>
      <div
        ref={viewportRef}
        role="application"
        aria-label={t("canvas.label", { name: ws.name })}
        tabIndex={-1}
        data-canvas-viewport
        className="relative flex-1 overflow-hidden outline-none"
        style={{ ...bgStyle, cursor, touchAction: "none" }}
        onPointerDownCapture={onPointerDownCapture}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onPointerLeave={() => (ctl.pointer.inside = false)}
        onDoubleClick={(e) => {
          // Duplo clique no vazio: "criar aqui" (nota, texto, terminal…)
          if ((e.target as HTMLElement).closest("[data-node], [role=toolbar]")) return;
          openMenu({ x: e.clientX, y: e.clientY, items: addMenuItems(local(e)) });
        }}
        onContextMenu={(e) => e.preventDefault()}
        onAuxClick={(e) => e.preventDefault()}
      >
        <div
          data-canvas-world
          className="absolute left-0 top-0 origin-top-left will-change-transform"
          style={{ transform: `translate(${camera.x}px, ${camera.y}px) scale(${camera.zoom})` }}
        >
          <CableLayer wsId={wsId} />
          <NodeLayer wsId={wsId} />
          {draft?.draw && (
            <div className="pointer-events-none absolute left-0 top-0" style={{ transform: `translate(${draft.x}px, ${draft.y}px)`, width: draft.w, height: draft.h }}>
              <DrawShape cfg={draft.draw} w={draft.w} h={draft.h} />
            </div>
          )}
        </div>

        {overlay.box && (
          <div className="pointer-events-none absolute border border-signal bg-signal-soft rounded-xs" style={toScreen(overlay.box)} />
        )}
        {overlay.target && (
          <div className="pointer-events-none absolute rounded-lg border-2 border-signal" style={toScreen(overlay.target)} />
        )}
        {overlay.line && (
          <svg className="pointer-events-none absolute inset-0 size-full" aria-hidden>
            <line
              x1={overlay.line.a.x * camera.zoom + camera.x}
              y1={overlay.line.a.y * camera.zoom + camera.y}
              x2={overlay.line.b.x * camera.zoom + camera.x}
              y2={overlay.line.b.y * camera.zoom + camera.y}
              stroke={overlay.line.tie ? "var(--orch-attention)" : "var(--orch-signal)"}
              strokeWidth={2}
              strokeDasharray="6 5"
              strokeLinecap="round"
            />
          </svg>
        )}
        {overlay.dropBinder && (
          <div className="pointer-events-none absolute rounded-lg border-2 border-accent bg-accent-soft" style={toScreen(overlay.dropBinder)} />
        )}
        {overlay.insert && (
          <div className="pointer-events-none absolute border-[1.5px] border-dashed border-accent bg-accent-soft rounded-lg" style={toScreen(overlay.insert)} />
        )}
        {overlay.guides?.map((g, i) =>
          g.axis === "x" ? (
            <div key={i} className="pointer-events-none absolute w-px bg-accent" style={{ left: g.at * camera.zoom + camera.x, top: g.from * camera.zoom + camera.y, height: (g.to - g.from) * camera.zoom }} />
          ) : (
            <div key={i} className="pointer-events-none absolute h-px bg-accent" style={{ top: g.at * camera.zoom + camera.y, left: g.from * camera.zoom + camera.x, width: (g.to - g.from) * camera.zoom }} />
          ),
        )}

        <SelectionBar wsId={wsId} camera={camera} hidden={!!overlay.box || !!overlay.guides || panning} />

        {tool === "drawing" && <DrawPalette />}
        <ConnectionsPopover />
        {tool !== "select" && tool !== "hand" && tool !== "drawing" && (
          <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 px-3 h-8 flex items-center rounded-md bg-glass border border-line text-xs text-fg-2 backdrop-blur">
            {t(tool === "connect" ? "cables.connectHint" : "toolbar.insertHint")}
          </div>
        )}

        <div className="absolute right-4 bottom-4 flex flex-col items-end gap-2" onPointerDown={(e) => e.stopPropagation()}>
          <Minimap wsId={wsId} viewport={size} />
          <ZoomControls zoom={camera.zoom} />
        </div>
      </div>
    </GesturesContext.Provider>
  );
}

/**
 * Grade de pontos desenhada pelo CSS do próprio viewport: custo ~zero, segue a câmera.
 *
 * Por que não tremer: com zoom, o espaçamento e a posição dos pontos caem entre pixels. Um ponto
 * pequeno de borda dura (<1 px) aparece ou some conforme cai no centro de um pixel, e isso pisca a
 * cada quadro do zoom. Então:
 * - o ponto tem raio ≥ 1 px e uma borda suave de 1 px (antisserrilhado estável em qualquer posição);
 * - as duas grades (de 20 e de 100) ficam sempre desenhadas e a fina some aos poucos quando fica
 *   densa, em vez de trocar de uma vez num limite de zoom (o "pulo" também parecia tremor).
 */
function gridStyle(bg: Workspace["background"], cam: { x: number; y: number; zoom: number }): React.CSSProperties {
  if (bg === "transparent") return { background: "transparent" };
  if (bg === "plain") return { background: "var(--orch-canvas)" };
  const r = Math.max(1, Math.min(1.6, 1.2 * cam.zoom));
  const dot = (alpha: number) => {
    const c = alpha >= 1 ? "var(--orch-grid)" : `color-mix(in srgb, var(--orch-grid) ${Math.round(alpha * 100)}%, transparent)`;
    return `radial-gradient(circle, ${c} ${(r - 0.5).toFixed(2)}px, transparent ${(r + 0.5).toFixed(2)}px)`;
  };
  const fine = 20 * cam.zoom;
  const coarse = 100 * cam.zoom;
  // Grade fina: inteira com 16 px de espaço ou mais, some até 8 px.
  const fineAlpha = Math.max(0, Math.min(1, (fine - 8) / 8));
  const layers: { img: string; s: number }[] = [{ img: dot(1), s: coarse }];
  if (fineAlpha > 0) layers.unshift({ img: dot(fineAlpha), s: fine });
  return {
    backgroundColor: "var(--orch-canvas)",
    backgroundImage: layers.map((l) => l.img).join(", "),
    backgroundSize: layers.map((l) => `${l.s}px ${l.s}px`).join(", "),
    backgroundPosition: layers.map((l) => `${cam.x - l.s / 2}px ${cam.y - l.s / 2}px`).join(", "),
  };
}
