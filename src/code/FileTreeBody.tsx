/**
 * Nó "Árvore de arquivos": navegar, criar, renomear, apagar e buscar arquivos; status do git;
 * diff com stage por arquivo e por linha; grafo de commits; editor com abas (CodeMirror).
 *
 * Arrastar um arquivo até um terminal cola o caminho (como soltar do sistema); soltar no canvas
 * cria um nó Arquivo. O caminho raiz é `file.path` do nó ou, sem ele, a pasta do workspace.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import i18n from "@/core/i18n";
import { ChevronDown, ChevronRight, File, Folder, GitBranch, LayoutGrid, List, RefreshCw, Search, SquareCode, X, GitCompare, GitGraph, Bot, ArrowUp, ArrowDownUp } from "lucide-react";
import type { CanvasNode, Id, TreeConfig, TreeMode } from "@/core/model";
import { useApp } from "@/state/appStore";
import { useCanvas } from "@/state/canvasStore";
import { IconButton, cx, openMenu, promptDialog, confirmDialog, type MenuItem } from "@/design/ui";
import { toast } from "@/design/ui/Toast";
import { updateNodes } from "@/canvas/ops";
import { addPaths } from "@/canvas/controller";
import { dropPaths, typeIntoTerminal } from "@/terminals/sessions";
import { extOf } from "@/canvas/bodies";
import { type DiffFile, type Entry, type StatusMap, basename, dirname, fileOp, folderState, git, join, listDir, parseDiff, parseStatus, rel, run, searchFiles, singleLinePatch } from "./git";
import { CodeEditor, type EditorHandle } from "./Editor";
import { gitMenu } from "./gitMenu";
import { quickLook, showCommit } from "./QuickLook";

const STATE_COLOR: Record<string, string> = { M: "text-attention", A: "text-success", "?": "text-success", D: "text-danger", R: "text-success", U: "text-danger" };

function setTree(wsId: Id, id: Id, patch: Partial<TreeConfig>) {
  const c = useCanvas.getState().canvases[wsId];
  if (!c) return;
  useCanvas.getState().commit(wsId, updateNodes(c.doc, [id], (n) => ({ ...n, tree: { mode: "list", ...n.tree, ...patch } })));
}

/** Menu com os terminais do workspace; `pick` recebe o escolhido. */
export function pickTerminal(wsId: Id, x: number, y: number, pick: (id: Id) => void) {
  const doc = useCanvas.getState().canvases[wsId]?.doc;
  const terms = doc ? Object.values(doc.nodes).filter((n) => n.kind === "terminal") : [];
  if (!terms.length) return toast("—");
  openMenu({ x, y, items: terms.map((n) => ({ label: n.title, onSelect: () => pick(n.id) })) });
}

/** Abre um arquivo: no app lembrado para a extensão ou no padrão do sistema. */
export async function openFile(path: string) {
  const app = useApp.getState().openWith?.[extOf(path)];
  if (app) {
    const r = await run(app, [path]);
    if (r.code !== 0) toast(r.stderr || app);
  } else await import("@tauri-apps/plugin-opener").then((m) => m.openPath(path)).catch(() => {});
}

export async function openWithPrompt(path: string, label: string) {
  const app = await promptDialog(label, useApp.getState().openWith?.[extOf(path)] ?? "");
  if (app == null) return;
  useApp.setState((s) => ({ openWith: { ...s.openWith, [extOf(path)]: app.trim() } }));
  if (app.trim()) await openFile(path);
}

/** Arrastar de dentro do nó: no fim, vê o que está embaixo do ponteiro. */
function dragProps(path: string) {
  return {
    draggable: true,
    onDragStart: (e: React.DragEvent) => {
      e.dataTransfer.setData("text/plain", path);
      e.dataTransfer.effectAllowed = "copy";
    },
    onDragEnd: (e: React.DragEvent) => {
      const el = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>("[data-node]");
      const self = (e.target as HTMLElement).closest<HTMLElement>("[data-node]");
      if (el && el === self) return;
      const id = el?.dataset.node;
      const ws = useApp.getState().activeWorkspaceId;
      const n = id && ws ? useCanvas.getState().canvases[ws]?.doc.nodes[id] : undefined;
      if (n?.kind === "terminal") void dropPaths(n.id, [path]);
      else if (!el) void addPaths([path], { x: e.clientX, y: e.clientY });
    },
  };
}

export function FileTreeBody({ node, wsId }: { node: CanvasNode; wsId: Id }) {
  const { t } = useTranslation();
  const wsDir = useApp((s) => s.workspaces.find((w) => w.id === wsId)?.dir ?? "");
  const root = node.file?.path || wsDir;
  const cfg: TreeConfig = { mode: "list", ...node.tree };
  const [status, setStatus] = useState<StatusMap>(new Map());
  const [branch, setBranch] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const [q, setQ] = useState("");
  const refresh = useCallback(() => setTick((n) => n + 1), []);

  useEffect(() => {
    if (!root) return;
    let alive = true;
    git(root, "status", "--porcelain=v1", "-uall", "-b")
      .then((out) => {
        if (!alive) return;
        const [head, ...rest] = out.split("\n");
        setBranch(head?.replace(/^## /, "").split("...")[0]?.replace("No commits yet on ", "") ?? null);
        setStatus(parseStatus(rest.join("\n")));
      })
      .catch(() => alive && (setBranch(null), setStatus(new Map())));
    return () => {
      alive = false;
    };
  }, [root, tick]);

  // Atualiza ao voltar o foco para a janela (o agente pode ter mexido nos arquivos).
  useEffect(() => {
    window.addEventListener("focus", refresh);
    // Varredura em segundo plano: a cada 5 s com a janela visível.
    const iv = window.setInterval(() => document.visibilityState === "visible" && document.hasFocus() && refresh(), 5000);
    return () => (window.removeEventListener("focus", refresh), window.clearInterval(iv));
  }, [refresh]);

  const openTab = (path: string) => {
    const tabs = cfg.tabs ?? [];
    setTree(wsId, node.id, { mode: "editor", tabs: tabs.includes(path) ? tabs : [...tabs, path], active: path });
  };

  if (!root) return <p className="p-4 text-sm text-fg-3">{t("canvas.placeholder.fileTree")}</p>;

  const modes: { id: TreeMode; icon: typeof List }[] = [
    { id: "list", icon: List },
    { id: "grid", icon: LayoutGrid },
    { id: "diff", icon: GitCompare },
    { id: "graph", icon: GitGraph },
    { id: "editor", icon: SquareCode },
  ];
  const ctx: Ctx = { root, wsId, status, refresh, openTab, t: (k, o) => t(k, o ?? {}), cfg, setCfg: (p) => setTree(wsId, node.id, p) };

  return (
    <div className="flex-1 min-h-0 flex flex-col text-sm" onPointerDown={(e) => e.stopPropagation()} onWheel={(e) => e.stopPropagation()}>
      <div className="flex items-center gap-0.5 px-1.5 h-9 border-b border-line shrink-0">
        {modes.map((m) => (
          <IconButton key={m.id} size="sm" label={t(`code.mode.${m.id}`)} active={cfg.mode === m.id} onClick={() => setTree(wsId, node.id, { mode: m.id })}>
            <m.icon size={14} />
          </IconButton>
        ))}
        <span className="flex-1" />
        {branch && (
          <button
            type="button"
            className="h-7 px-2 max-w-40 flex items-center gap-1 rounded-md text-xs text-fg-2 hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-signal"
            onClick={(e) => void gitMenu(root, e.clientX, e.clientY, refresh)}
            aria-label={t("code.git.menu")}
          >
            <GitBranch size={13} className="shrink-0" /> <span className="truncate">{branch}</span>
          </button>
        )}
        <IconButton size="sm" label={t("code.reverse")} active={!!cfg.reverse} onClick={() => setTree(wsId, node.id, { reverse: !cfg.reverse })}>
          <ArrowDownUp size={13} />
        </IconButton>
        <IconButton size="sm" label={t("code.refresh")} onClick={refresh}>
          <RefreshCw size={13} />
        </IconButton>
      </div>
      {(cfg.mode === "list" || cfg.mode === "grid") && (
        <label className="flex items-center gap-1.5 mx-1.5 mt-1.5 h-7 px-2 rounded-md bg-bg border border-line text-fg-3 focus-within:border-signal shrink-0">
          <Search size={12} aria-hidden />
          <input value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === "Escape" && setQ("")} placeholder={t("code.search")} aria-label={t("code.search")} className="flex-1 min-w-0 bg-transparent text-xs text-fg outline-none" />
        </label>
      )}
      <div className="flex-1 min-h-0 flex flex-col">
        {q.trim() && (cfg.mode === "list" || cfg.mode === "grid") ? (
          <SearchResults ctx={ctx} q={q} key={tick} />
        ) : cfg.mode === "list" ? (
          <div className="flex-1 overflow-auto py-1">
            <Dir ctx={ctx} dir={root} depth={0} tick={tick} />
          </div>
        ) : cfg.mode === "grid" ? (
          <Grid ctx={ctx} tick={tick} />
        ) : cfg.mode === "diff" ? (
          <Diff ctx={ctx} tick={tick} />
        ) : cfg.mode === "graph" ? (
          <Graph root={root} tick={tick} onChange={refresh} />
        ) : (
          <Tabs ctx={ctx} cfg={cfg} node={node} />
        )}
      </div>
    </div>
  );
}

type Ctx = { root: string; wsId: Id; status: StatusMap; refresh: () => void; openTab: (p: string) => void; t: (k: string, o?: Record<string, unknown>) => string; cfg: TreeConfig; setCfg: (p: Partial<TreeConfig>) => void };

/** Pastas antes de arquivos; fixados no topo; ordem reversa opcional. */
export function sortEntries(list: Entry[], pinned: string[] = [], reverse = false): Entry[] {
  const pin = new Set(pinned);
  return [...list].sort((a, b) => Number(pin.has(b.path)) - Number(pin.has(a.path)) || Number(b.dir) - Number(a.dir) || (reverse ? -1 : 1) * a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" }));
}

function entryMenu(ctx: Ctx, e: Entry | { path: string; dir: true; name: string }, x: number, y: number) {
  const { t } = ctx;
  const dir = e.dir ? e.path : dirname(e.path);
  const act = (f: () => Promise<unknown>) => () => void f().then(ctx.refresh).catch((err) => toast(String(err)));
  const create = (kind: "touch" | "mkdir") =>
    act(async () => {
      const name = await promptDialog(t(kind === "touch" ? "code.newFile" : "code.newFolder"));
      if (name?.trim()) await fileOp(kind, join(dir, name.trim()));
    });
  const items: MenuItem[] = [
    { label: t("code.newFile"), onSelect: create("touch") },
    { label: t("code.newFolder"), onSelect: create("mkdir") },
    { type: "separator" },
  ];
  if (!e.dir) {
    items.push(
      { label: t("code.openTab"), onSelect: () => ctx.openTab(e.path) },
      { label: t("code.quickLook"), onSelect: () => quickLook(e.path) },
      { label: t("code.open"), onSelect: () => void openFile(e.path) },
      { label: t("code.openWith"), onSelect: () => void openWithPrompt(e.path, t("code.openWithPrompt", { ext: extOf(e.path) || "—" })) },
      { label: t("code.sendPath"), onSelect: () => pickTerminal(ctx.wsId, x, y, (id) => void dropPaths(id, [e.path])) },
    );
  }
  if (e.path !== ctx.root) {
    items.push(
      { label: t("code.rename"), onSelect: act(async () => {
        const name = await promptDialog(t("code.rename"), e.name);
        if (name?.trim() && name.trim() !== e.name) await fileOp("rename", e.path, join(dirname(e.path), name.trim()));
      }) },
      { label: t("code.move"), onSelect: act(async () => {
        const to = await promptDialog(t("code.moveTo"), rel(ctx.root, dirname(e.path)) || ".");
        if (to?.trim()) await fileOp("rename", e.path, join(join(ctx.root, to.trim() === "." ? "" : to.trim()), e.name));
      }) },
      { label: (ctx.cfg.pinned ?? []).includes(e.path) ? t("code.unpin") : t("code.pin"), onSelect: () => {
        const p = ctx.cfg.pinned ?? [];
        ctx.setCfg({ pinned: p.includes(e.path) ? p.filter((x) => x !== e.path) : [...p, e.path] });
      } },
      { label: t("code.duplicate"), onSelect: act(() => fileOp("copy", e.path, join(dirname(e.path), `${e.name.replace(/(\.[^.]*)?$/, " copy$1")}`))) },
      { label: t("code.copyPath"), onSelect: () => void navigator.clipboard.writeText(e.path) },
      { type: "separator" },
      { label: t("common.delete"), danger: true, onSelect: act(async () => {
        if (await confirmDialog(t("code.confirmDelete", { name: e.name }), { danger: true })) await fileOp("remove", e.path);
      }) },
    );
  }
  openMenu({ x, y, items });
}

function Badge({ ctx, path, dir }: { ctx: Ctx; path: string; dir: boolean }) {
  const r = rel(ctx.root, path);
  const s = dir ? folderState(ctx.status, r) : ctx.status.get(r)?.state;
  if (!s) return null;
  return <span className={cx("ml-auto pl-2 text-2xs font-mono", STATE_COLOR[s])}>{dir ? "•" : s === "?" ? "U" : s}</span>;
}

function Row({ ctx, e, depth, open, onToggle }: { ctx: Ctx; e: Entry; depth: number; open?: boolean; onToggle?: () => void }) {
  const r = rel(ctx.root, e.path);
  const s = e.dir ? undefined : ctx.status.get(r)?.state;
  return (
    <button
      type="button"
      {...dragProps(e.path)}
      onClick={() => (e.dir ? onToggle?.() : ctx.openTab(e.path))}
      onKeyDown={(ev) => {
        if (ev.key === " " && !e.dir) {
          ev.preventDefault();
          ev.stopPropagation();
          quickLook(e.path);
        }
      }}
      onContextMenu={(ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        entryMenu(ctx, e, ev.clientX, ev.clientY);
      }}
      style={{ paddingLeft: 6 + depth * 12 }}
      className={cx("w-full h-6 pr-2 flex items-center gap-1 text-left text-xs hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-signal -outline-offset-2", s ? STATE_COLOR[s] : "text-fg-2")}
    >
      {e.dir ? (open ? <ChevronDown size={12} className="shrink-0 text-fg-3" /> : <ChevronRight size={12} className="shrink-0 text-fg-3" />) : <span className="w-3 shrink-0" />}
      {e.dir ? <Folder size={13} className="shrink-0 text-signal" aria-hidden /> : <File size={13} className="shrink-0 text-fg-3" aria-hidden />}
      <span className={cx("truncate", e.link && "italic")}>{e.name}</span>
      <Badge ctx={ctx} path={e.path} dir={e.dir} />
    </button>
  );
}

function useList(dir: string, tick: number) {
  const [list, setList] = useState<Entry[] | null>(null);
  useEffect(() => {
    let alive = true;
    listDir(dir)
      .then((l) => alive && setList(l))
      .catch(() => alive && setList([]));
    return () => {
      alive = false;
    };
  }, [dir, tick]);
  return list;
}

function Dir({ ctx, dir, depth, tick }: { ctx: Ctx; dir: string; depth: number; tick: number }) {
  const raw = useList(dir, tick);
  const list = useMemo(() => raw && sortEntries(raw, ctx.cfg.pinned, ctx.cfg.reverse), [raw, ctx.cfg.pinned, ctx.cfg.reverse]);
  const [open, setOpen] = useState<Record<string, boolean>>({});
  if (!list) return <p className="px-3 text-2xs text-fg-3">…</p>;
  if (!list.length && depth === 0)
    return (
      <p className="px-3 py-2 text-xs text-fg-3" onContextMenu={(ev) => (ev.preventDefault(), entryMenu(ctx, { path: dir, dir: true, name: basename(dir) }, ev.clientX, ev.clientY))}>
        {ctx.t("code.empty")}
      </p>
    );
  return (
    <div role={depth === 0 ? "tree" : "group"} onContextMenu={depth === 0 ? (ev) => (ev.preventDefault(), entryMenu(ctx, { path: dir, dir: true, name: basename(dir) }, ev.clientX, ev.clientY)) : undefined}>
      {list.map((e) => (
        <div key={e.path}>
          <Row ctx={ctx} e={e} depth={depth} open={open[e.path]} onToggle={() => setOpen((o) => ({ ...o, [e.path]: !o[e.path] }))} />
          {e.dir && open[e.path] && <Dir ctx={ctx} dir={e.path} depth={depth + 1} tick={tick} />}
        </div>
      ))}
    </div>
  );
}

function Grid({ ctx, tick }: { ctx: Ctx; tick: number }) {
  const [dir, setDir] = useState(ctx.root);
  const list = useList(dir, tick);
  return (
    <div className="flex-1 min-h-0 flex flex-col">
      <div className="flex items-center gap-1 px-2 h-7 text-2xs text-fg-3 shrink-0">
        <IconButton size="sm" label={ctx.t("code.up")} disabled={dir === ctx.root} onClick={() => setDir(dirname(dir))}>
          <ArrowUp size={12} />
        </IconButton>
        <span className="truncate">{rel(ctx.root, dir) || basename(ctx.root)}</span>
      </div>
      <div className="flex-1 overflow-auto grid grid-cols-[repeat(auto-fill,minmax(84px,1fr))] content-start gap-1 p-1.5">
        {(list ?? []).map((e) => (
          <button
            key={e.path}
            type="button"
            {...dragProps(e.path)}
            onDoubleClick={() => (e.dir ? setDir(e.path) : ctx.openTab(e.path))}
            onClick={(ev) => ev.detail === 1 && e.dir && setDir(e.path)}
            onContextMenu={(ev) => (ev.preventDefault(), ev.stopPropagation(), entryMenu(ctx, e, ev.clientX, ev.clientY))}
            className="h-20 p-1.5 flex flex-col items-center justify-center gap-1 rounded-md hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-signal"
          >
            {e.dir ? <Folder size={26} className="text-signal" aria-hidden /> : <File size={26} className="text-fg-3" aria-hidden />}
            <span className="w-full text-2xs text-center text-fg-2 truncate">{e.name}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

function SearchResults({ ctx, q }: { ctx: Ctx; q: string }) {
  const content = q.trimStart().startsWith(">");
  const query = q.trim().replace(/^>\s*/, "");
  const [res, setRes] = useState<[string, number, string][] | null>(null);
  useEffect(() => {
    if (!query) return;
    let alive = true;
    const h = window.setTimeout(() => void searchFiles(ctx.root, query, content).then((r) => alive && setRes(r)), 200);
    return () => {
      alive = false;
      window.clearTimeout(h);
    };
  }, [ctx.root, query, content]);
  if (!res) return <p className="p-3 text-2xs text-fg-3">…</p>;
  if (!res.length) return <p className="p-3 text-xs text-fg-3">{ctx.t("code.noResults")}</p>;
  return (
    <div className="flex-1 overflow-auto py-1">
      {res.map(([p, line, snip]) => (
        <button key={`${p}:${line}`} type="button" {...dragProps(p)} onClick={() => ctx.openTab(p)} className="w-full px-2 py-1 flex flex-col text-left hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-signal">
          <span className="text-xs text-fg truncate">{rel(ctx.root, p)}{line ? `:${line}` : ""}</span>
          {snip && <span className="text-2xs font-mono text-fg-3 truncate">{snip}</span>}
        </button>
      ))}
    </div>
  );
}

function Diff({ ctx, tick }: { ctx: Ctx; tick: number }) {
  const { t } = ctx;
  const [files, setFiles] = useState<{ staged: DiffFile[]; work: DiffFile[] } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [msg, setMsg] = useState("");
  useEffect(() => {
    let alive = true;
    Promise.all([git(ctx.root, "diff", "--cached", "--no-color"), git(ctx.root, "diff", "--no-color")])
      .then(([s, w]) => alive && (setFiles({ staged: parseDiff(s), work: parseDiff(w) }), setErr(null)))
      .catch((e) => alive && setErr(String(e.message ?? e)));
    return () => {
      alive = false;
    };
  }, [ctx.root, tick]);
  const untracked = useMemo(() => [...ctx.status].filter(([, s]) => s.state === "?").map(([p]) => p), [ctx.status]);
  const act = (...args: string[]) => void git(ctx.root, ...args).then(ctx.refresh).catch((e) => toast(String(e.message ?? e)));
  const conflicts = useMemo(() => [...ctx.status].filter(([, s]) => s.state === "U").map(([p]) => p), [ctx.status]);
  const resolve = (p: string, side: "ours" | "theirs") =>
    void git(ctx.root, "checkout", `--${side}`, "--", p).then(() => git(ctx.root, "add", "--", p)).then(ctx.refresh).catch((e) => toast(String(e.message ?? e)));
  /** Cita um bloco do diff (do cabeçalho @@ até o próximo) num terminal. */
  const quoteHunk = (f: DiffFile, idx: number, x: number, y: number) => {
    const end = f.lines.findIndex((l, j) => j > idx && l.kind === "hunk");
    const body = f.lines.slice(idx, end < 0 ? undefined : end).map((l) => l.text).join("\n");
    pickTerminal(ctx.wsId, x, y, (id) => typeIntoTerminal(id, `${f.path}:\n\`\`\`diff\n${body}\n\`\`\`\n`));
  };
  const applyLine = async (f: DiffFile, idx: number, cached: boolean, reverse: boolean) => {
    // Acha o bloco da linha `idx`.
    let h = idx;
    while (h >= 0 && f.lines[h]!.kind !== "hunk") h--;
    let end = idx;
    while (end + 1 < f.lines.length && f.lines[end + 1]!.kind !== "hunk") end++;
    const body = f.lines.slice(h + 1, end + 1);
    const patch = singleLinePatch(f.path, f.lines[h]!.text, body, idx - h - 1);
    const args = ["apply", "--unidiff-zero", ...(cached ? ["--cached"] : []), ...(reverse ? ["-R"] : []), "-"];
    const r = await import("@tauri-apps/api/core").then((m) => m.invoke<{ code: number; stderr: string }>("proc_run_stdin", { program: "git", args, cwd: ctx.root, stdin: patch }));
    if (r.code !== 0) toast(r.stderr);
    ctx.refresh();
  };
  const review = (x: number, y: number, text: string) =>
    pickTerminal(ctx.wsId, x, y, (id) => typeIntoTerminal(id, `${t("code.reviewPrompt")}\n\n\`\`\`diff\n${text.slice(0, 60000)}\n\`\`\``));
  const all = (fs: DiffFile[]) => fs.map((f) => f.lines.map((l) => l.text).join("\n")).join("\n");

  if (err) return <p className="p-3 text-xs text-fg-3 break-words">{err}</p>;
  if (!files) return <p className="p-3 text-2xs text-fg-3">…</p>;
  const section = (title: string, list: DiffFile[], staged: boolean) =>
    list.length > 0 && (
      <section>
        <h3 className="sticky top-0 z-10 px-2 h-6 flex items-center bg-surface text-2xs uppercase tracking-wider text-fg-3">
          {title} · {list.length}
          <button type="button" className="ml-auto hover:text-fg" onClick={(e) => review(e.clientX, e.clientY, all(list))}>
            <Bot size={12} className="inline" /> {t("code.review")}
          </button>
        </h3>
        {list.map((f) => (
          <details key={f.path} open={list.length < 6} className="border-b border-line">
            <summary className="px-2 h-6 flex items-center gap-1 text-xs cursor-pointer hover:bg-surface-2">
              <span className="truncate flex-1">{f.path}</span>
              {staged ? (
                <button type="button" className="text-2xs text-fg-3 hover:text-fg" onClick={(e) => (e.preventDefault(), act("restore", "--staged", "--", f.path))}>{t("code.git.unstage")}</button>
              ) : (
                <>
                  <button type="button" className="text-2xs text-fg-3 hover:text-fg" onClick={(e) => (e.preventDefault(), act("add", "--", f.path))}>{t("code.git.stage")}</button>
                  <button type="button" className="text-2xs text-fg-3 hover:text-danger ml-1" onClick={(e) => {
                    e.preventDefault();
                    void confirmDialog(t("code.git.confirmDiscard", { name: f.path }), { danger: true }).then((ok) => ok && act("checkout", "--", f.path));
                  }}>{t("code.git.discard")}</button>
                </>
              )}
            </summary>
            <pre className="text-[11px] leading-4 font-mono overflow-x-auto">
              {f.lines.map((l, i) =>
                l.kind === "meta" ? null : (
                  <div
                    key={i}
                    title={l.kind === "add" || l.kind === "del" ? t(staged ? "code.git.unstageLine" : "code.git.stageLine") : l.kind === "hunk" ? t("code.git.quoteHunk") : undefined}
                    onClick={(ev) => {
                      if (l.kind === "add" || l.kind === "del") void applyLine(f, i, true, staged);
                      else if (l.kind === "hunk") quoteHunk(f, i, ev.clientX, ev.clientY);
                    }}
                    className={cx("px-2 whitespace-pre", l.kind === "add" && "bg-[color-mix(in_srgb,var(--orch-success)_14%,transparent)] cursor-pointer", l.kind === "del" && "bg-[color-mix(in_srgb,var(--orch-danger)_14%,transparent)] cursor-pointer", l.kind === "hunk" && "text-signal cursor-pointer hover:underline", l.kind === "ctx" && "text-fg-3")}
                  >
                    {l.text}
                  </div>
                ),
              )}
            </pre>
          </details>
        ))}
      </section>
    );
  const nothing = !files.staged.length && !files.work.length && !untracked.length;
  return (
    <div className="flex-1 min-h-0 flex flex-col">
      <div className="flex-1 overflow-auto">
        {nothing && !conflicts.length && <p className="p-3 text-xs text-fg-3">{t("code.git.clean")}</p>}
        {conflicts.length > 0 && (
          <section>
            <h3 className="px-2 h-6 flex items-center bg-surface text-2xs uppercase tracking-wider text-danger">{t("code.git.conflicts")} · {conflicts.length}</h3>
            {conflicts.map((p) => (
              <div key={p} className="px-2 h-6 flex items-center gap-2 text-xs text-danger">
                <button type="button" className="truncate flex-1 text-left hover:underline" onClick={() => ctx.openTab(join(ctx.root, p))}>{p}</button>
                <button type="button" className="text-2xs text-fg-3 hover:text-fg" onClick={() => resolve(p, "ours")}>{t("code.git.ours")}</button>
                <button type="button" className="text-2xs text-fg-3 hover:text-fg" onClick={() => resolve(p, "theirs")}>{t("code.git.theirs")}</button>
              </div>
            ))}
          </section>
        )}
        {section(t("code.git.staged"), files.staged, true)}
        {section(t("code.git.changes"), files.work, false)}
        {untracked.length > 0 && (
          <section>
            <h3 className="px-2 h-6 flex items-center bg-surface text-2xs uppercase tracking-wider text-fg-3">{t("code.git.untracked")} · {untracked.length}</h3>
            {untracked.map((p) => (
              <div key={p} className="px-2 h-6 flex items-center text-xs text-signal">
                <span className="truncate flex-1">{p}</span>
                <button type="button" className="text-2xs text-fg-3 hover:text-fg" onClick={() => act("add", "--", p)}>{t("code.git.stage")}</button>
              </div>
            ))}
          </section>
        )}
      </div>
      <form
        className="flex gap-1 p-1.5 border-t border-line shrink-0"
        onSubmit={(e) => {
          e.preventDefault();
          if (!msg.trim()) return;
          const args = files.staged.length ? ["commit", "-m", msg] : ["commit", "-am", msg];
          void git(ctx.root, ...args).then(() => (setMsg(""), ctx.refresh(), toast(t("code.git.committed")))).catch((er) => toast(String(er.message ?? er)));
        }}
      >
        <input value={msg} onChange={(e) => setMsg(e.target.value)} onKeyDown={(e) => e.stopPropagation()} placeholder={t("code.git.message")} aria-label={t("code.git.message")} className="flex-1 min-w-0 h-7 px-2 rounded-md bg-bg border border-line text-xs outline-none focus:border-signal" />
        <button type="submit" className="h-7 px-2 rounded-md bg-signal text-on-signal text-xs font-semibold disabled:opacity-50" disabled={!msg.trim()}>{t("code.git.commit")}</button>
      </form>
    </div>
  );
}

function Graph({ root, tick, onChange }: { root: string; tick: number; onChange: () => void }) {
  const [out, setOut] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    git(root, "log", "--graph", "--oneline", "--decorate", "--all", "-n", "300", "--no-color")
      .then((o) => alive && setOut(o))
      .catch((e) => alive && setOut(String(e.message ?? e)));
    return () => {
      alive = false;
    };
  }, [root, tick]);
  const undo = async () => {
    if (!(await confirmDialog(i18n.t("code.git.confirmUndo")))) return;
    await git(root, "reset", "--soft", "HEAD~1").then(() => (toast(i18n.t("code.git.undone")), setOut(null), onChange()), (e) => toast(String(e.message ?? e)));
  };
  return (
    <div className="flex-1 min-h-0 flex flex-col">
      <pre className="flex-1 overflow-auto p-2 text-[11px] leading-4 font-mono text-fg-2 select-text">
        {out === null
          ? "…"
          : out.split("\n").map((l, i) => {
              const h = /^[*|\\/_ ]*?([0-9a-f]{7,40})\s/.exec(l)?.[1];
              return h ? (
                <div key={i} className="cursor-pointer hover:bg-surface-2" title={i18n.t("code.git.details")} onClick={() => showCommit(root, h)}>
                  {l}
                </div>
              ) : (
                <div key={i}>{l}</div>
              );
            })}
      </pre>
      <div className="flex justify-end p-1.5 border-t border-line shrink-0">
        <button type="button" className="h-7 px-2 rounded-md text-xs text-fg-2 hover:bg-surface-2" onClick={() => void undo()}>
          {i18n.t("code.git.undoCommit")}
        </button>
      </div>
    </div>
  );
}

function Tabs({ ctx, cfg, node }: { ctx: Ctx; cfg: TreeConfig; node: CanvasNode }) {
  const { t } = ctx;
  const tabs = cfg.tabs ?? [];
  const active = cfg.active && tabs.includes(cfg.active) ? cfg.active : tabs[0];
  const [dirty, setDirty] = useState<Record<string, boolean>>({});
  const handle = useRef<EditorHandle | null>(null);
  const close = async (p: string) => {
    if (dirty[p] && !(await confirmDialog(t("code.unsaved", { name: basename(p) }), { danger: true }))) return;
    const rest = tabs.filter((x) => x !== p);
    setTree(ctx.wsId, node.id, { tabs: rest, active: p === active ? rest[rest.length - 1] : active });
  };
  if (!active) return <p className="p-4 text-xs text-fg-3">{t("code.noTabs")}</p>;
  return (
    <div className="flex-1 min-h-0 flex flex-col">
      <div role="tablist" className="flex items-center overflow-x-auto border-b border-line shrink-0">
        {tabs.map((p) => (
          <div key={p} role="tab" aria-selected={p === active} className={cx("group h-7 pl-2 pr-1 flex items-center gap-1 text-xs border-r border-line shrink-0", p === active ? "bg-bg text-fg" : "text-fg-3 hover:text-fg")}>
            <button type="button" onClick={() => setTree(ctx.wsId, node.id, { active: p })} onAuxClick={(e) => e.button === 1 && void close(p)} title={p} className="max-w-32 truncate">
              {dirty[p] && "● "}{basename(p)}
            </button>
            <button type="button" aria-label={t("common.close")} onClick={() => void close(p)} className="size-4 grid place-items-center rounded-sm opacity-60 hover:opacity-100 hover:bg-surface-2">
              <X size={11} />
            </button>
          </div>
        ))}
        <span className="flex-1" />
        <IconButton size="sm" label={t("code.sendSelection")} onClick={(e) => {
          const text = handle.current?.selection() ?? "";
          if (text) pickTerminal(ctx.wsId, e.clientX, e.clientY, (id) => typeIntoTerminal(id, `${rel(ctx.root, active)}:\n\`\`\`${extOf(active)}\n${text}\n\`\`\``));
        }}>
          <Bot size={13} />
        </IconButton>
      </div>
      <CodeEditor key={active} path={active} onReady={(h) => (handle.current = h)} onDirty={(d) => setDirty((s) => (s[active] === d ? s : { ...s, [active]: d }))} />
    </div>
  );
}
