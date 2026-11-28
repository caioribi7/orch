/**
 * Ligações entre workspaces ("Nome @ Workspace").
 *
 * Os cabos normais moram no canvas de cada workspace; uma ligação entre dois canvases não cabe em
 * nenhum deles, então fica em state.json (`links`). Ela não é desenhada (os nós estão em telas
 * diferentes): aparece no selo de cabos, no popover e no `orch list`, com a mesma regra de alcance.
 */
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { create } from "zustand";
import { Search } from "lucide-react";
import type { CanvasNode, CrossLink, Id } from "@/core/model";
import { Dialog } from "@/design/ui";
import { toast } from "@/design/ui/Toast";
import { useApp } from "@/state/appStore";
import { useCanvas } from "@/state/canvasStore";
import { loadCanvas } from "@/state/persist";
import { installSkillsFor } from "@/bridge/skill";
import { KIND_META } from "../kinds";
import { focusNode } from "../controller";

export const LINKABLE: CanvasNode["kind"][] = ["terminal", "note", "binder", "squad"];

/** Ligações de um nó, com a outra ponta. */
export function linksOf(links: CrossLink[] | undefined, ws: Id, node: Id): { link: CrossLink; other: CrossLink["a"] }[] {
  const out: { link: CrossLink; other: CrossLink["a"] }[] = [];
  for (const l of links ?? []) {
    if (l.a.ws === ws && l.a.node === node) out.push({ link: l, other: l.b });
    else if (l.b.ws === ws && l.b.node === node) out.push({ link: l, other: l.a });
  }
  return out;
}

export function wsName(ws: Id): string {
  return useApp.getState().workspaces.find((w) => w.id === ws)?.name ?? "?";
}

/** "Nome @ Workspace" (o canvas da outra ponta pode ainda não estar carregado). */
export function linkLabel(end: CrossLink["a"]): string {
  const n = useCanvas.getState().canvases[end.ws]?.doc.nodes[end.node];
  return `${n?.title ?? "…"} @ ${wsName(end.ws)}`;
}

/** Vai até a outra ponta: troca de workspace e centraliza o nó. */
export function goToEnd(end: CrossLink["a"]) {
  useApp.getState().setActiveWorkspace(end.ws);
  void loadCanvas(end.ws).then(() =>
    window.setTimeout(() => {
      useCanvas.getState().setSelection(end.ws, [end.node]);
      focusNode(end.node);
    }, 120),
  );
}

/** Tira ligações cujo nó foi apagado (só olha canvases carregados: os outros ainda não mudaram). */
export function startLinkJanitor() {
  return useCanvas.subscribe((st) => {
    const links = useApp.getState().links ?? [];
    const gone = links.filter((l) =>
      [l.a, l.b].some((end) => {
        const c = st.canvases[end.ws];
        return c && !c.doc.nodes[end.node];
      }),
    );
    if (gone.length) useApp.getState().removeLinks(gone.map((l) => l.id));
  });
}

// ---------- diálogo "Conectar a outro workspace…" ----------

export const useLinkDialog = create<{ from: { ws: Id; node: Id } | null }>()(() => ({ from: null }));

export const openLinkDialog = (ws: Id, node: Id) => useLinkDialog.setState({ from: { ws, node } });

export function LinkDialogHost() {
  const from = useLinkDialog((s) => s.from);
  return from ? <LinkDialog from={from} /> : null;
}

function LinkDialog({ from }: { from: { ws: Id; node: Id } }) {
  const { t } = useTranslation();
  const workspaces = useApp((s) => s.workspaces);
  const canvases = useCanvas((s) => s.canvases);
  const [q, setQ] = useState("");
  const close = () => useLinkDialog.setState({ from: null });
  const others = useMemo(() => workspaces.filter((w) => w.id !== from.ws), [workspaces, from.ws]);

  useEffect(() => {
    for (const w of others) void loadCanvas(w.id);
  }, [others]);

  const lower = q.trim().toLocaleLowerCase();
  const groups = others.map((w) => {
    const doc = canvases[w.id]?.doc;
    const nodes = doc
      ? doc.order.map((id) => doc.nodes[id]!).filter((n) => LINKABLE.includes(n.kind) && (!lower || n.title.toLocaleLowerCase().includes(lower) || w.name.toLocaleLowerCase().includes(lower)))
      : [];
    return { w, nodes, loading: !doc };
  });
  const source = canvases[from.ws]?.doc.nodes[from.node];

  const pick = (ws: Id, n: CanvasNode) => {
    const id = useApp.getState().addLink(from, { ws, node: n.id });
    if (!id) toast(t("cables.already"));
    else {
      toast(t("links.made", { name: `${n.title} @ ${wsName(ws)}` }));
      if (source?.kind === "terminal" || n.kind === "terminal") void installSkillsFor();
    }
    close();
  };

  return (
    <Dialog open title={t("links.title", { name: source?.title ?? "" })} onClose={close} width={520}>
      <label className="flex items-center gap-2 h-9 px-2.5 rounded-md bg-bg border border-line text-fg-3 focus-within:border-signal mb-3">
        <Search size={14} aria-hidden />
        <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("links.search")} aria-label={t("links.search")} className="flex-1 bg-transparent text-sm text-fg outline-none focus-visible:outline-none" />
      </label>
      <div className="max-h-96 overflow-y-auto flex flex-col gap-3">
        {!others.length && <p className="text-sm text-fg-3">{t("links.noOthers")}</p>}
        {groups.map(({ w, nodes, loading }) => (
          <section key={w.id}>
            <h3 className="text-2xs uppercase tracking-wider text-fg-3 mb-1">{w.name}</h3>
            {loading && <p className="text-xs text-fg-3">…</p>}
            {!loading && !nodes.length && <p className="text-xs text-fg-3">{t("links.empty")}</p>}
            {nodes.map((n) => {
              const Icon = KIND_META[n.kind].icon;
              return (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => pick(w.id, n)}
                  className="w-full h-8 px-2 flex items-center gap-2 rounded-md text-sm text-left hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-signal"
                >
                  <Icon size={14} className="text-fg-3 shrink-0" aria-hidden />
                  <span className="truncate">{n.title}</span>
                  <span className="ml-auto text-2xs text-fg-3">{t(`canvas.kinds.${n.kind}`)}</span>
                </button>
              );
            })}
          </section>
        ))}
      </div>
    </Dialog>
  );
}
