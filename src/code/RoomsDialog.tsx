/**
 * Visão geral das Branch Rooms do workspace atual (Ctrl+Alt+R): criar (worktree/cópia/de um PR),
 * status, Land, abrir no IDE, descarregar e apagar. Setas ↑/↓ navegam; Enter abre.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { create } from "zustand";
import { GitBranch, Plus } from "lucide-react";
import type { Id, RoomInfo } from "@/core/model";
import { Button, Dialog, cx, confirmDialog, openMenu, promptDialog } from "@/design/ui";
import { toast } from "@/design/ui/Toast";
import { useApp } from "@/state/appStore";
import { hibernateWorkspace } from "@/terminals/sessions";
import { type LandMethod, createRoom, deleteRoom, landRoom, openInIde, renameRoom, reviewPrompt, setRoomStatus, trackPr } from "./rooms";
import { typeIntoTerminal } from "@/terminals/sessions";
import { useCanvas } from "@/state/canvasStore";

export const useRoomsDialog = create<{ open: boolean }>()(() => ({ open: false }));
export const openRooms = () => useRoomsDialog.setState({ open: true });

const STATUSES: NonNullable<RoomInfo["status"]>[] = ["working", "blocked", "review", "done"];
const DOT: Record<string, string> = { working: "bg-signal", blocked: "bg-danger", review: "bg-attention", done: "bg-fg-3" };

export function RoomsDialogHost() {
  return useRoomsDialog((s) => s.open) ? <RoomsDialog /> : null;
}

function RoomsDialog() {
  const { t } = useTranslation();
  const close = () => useRoomsDialog.setState({ open: false });
  const active = useApp((s) => s.workspaces.find((w) => w.id === s.activeWorkspaceId));
  const parentId = active?.room?.parent ?? active?.id;
  const parent = useApp((s) => s.workspaces.find((w) => w.id === parentId));
  const workspaces = useApp((s) => s.workspaces);
  const rooms = useMemo(() => workspaces.filter((w) => w.room?.parent === parentId), [workspaces, parentId]);
  const [sel, setSel] = useState(0);
  const [busy, setBusy] = useState(false);
  const list = useRef<HTMLDivElement>(null);

  useEffect(() => {
    for (const r of rooms) if (r.room?.pr && r.room.status !== "done") void trackPr(r.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const task = async (f: () => Promise<unknown>, done?: string) => {
    setBusy(true);
    try {
      const r = await f();
      toast(typeof r === "string" ? r : (done ?? "✓"));
    } catch (e) {
      toast(String((e as Error).message ?? e));
    } finally {
      setBusy(false);
    }
  };

  const newRoom = (x: number, y: number) =>
    openMenu({
      x,
      y,
      items: [
        { label: t("rooms.newWorktree"), onSelect: () => void ask("worktree") },
        { label: t("rooms.newCopy"), onSelect: () => void ask("copy") },
        { label: t("rooms.fromPr"), onSelect: () => void fromPr() },
        { label: t("rooms.fromBranch"), onSelect: () => void fromBranch() },
      ],
    });
  const ask = async (kind: RoomInfo["kind"]) => {
    const name = (await promptDialog(t("rooms.name")))?.trim();
    if (name && parentId) await task(() => createRoom(parentId, name, { kind }), t("rooms.created", { name }));
  };
  const fromBranch = async () => {
    const branch = (await promptDialog(t("rooms.branchName")))?.trim();
    if (branch && parentId) await task(() => createRoom(parentId, branch.replace(/^.*\//, ""), { branch }), t("rooms.created", { name: branch }));
  };
  const askReview = (id: Id) => {
    const w = useApp.getState().workspaces.find((x) => x.id === id);
    const term = Object.values(useCanvas.getState().canvases[id]?.doc.nodes ?? {}).find((n) => n.kind === "terminal");
    if (!w || !term) return toast(t("rooms.noAgent"));
    typeIntoTerminal(term.id, reviewPrompt(w));
    toast(t("rooms.reviewSent", { name: term.title }));
  };
  const fromPr = async () => {
    const n = Number((await promptDialog(t("rooms.prNumber")))?.replace(/\D/g, ""));
    if (n && parentId) await task(() => createRoom(parentId, `PR ${n}`, { fromPr: n }), t("rooms.created", { name: `PR ${n}` }));
  };
  const land = (id: Id, x: number, y: number) =>
    openMenu({
      x,
      y,
      items: (["merge", "squash", "rebase", "pr"] as LandMethod[]).map((m) => ({ label: t(`rooms.land.${m}`), onSelect: () => void task(() => landRoom(id, m)) })),
    });
  const remove = async (id: Id, name: string) => {
    if (await confirmDialog(t("rooms.confirmDelete", { name }), { danger: true, confirmLabel: t("common.delete") })) await task(() => deleteRoom(id), t("rooms.deleted"));
  };
  const goTo = (id: Id) => {
    useApp.getState().setActiveWorkspace(id);
    close();
  };

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const n = Math.max(0, Math.min(rooms.length - 1, sel + (e.key === "ArrowDown" ? 1 : -1)));
      setSel(n);
      list.current?.querySelectorAll<HTMLElement>("[data-room]")[n]?.focus();
    } else if (e.key === "Enter" && rooms[sel] && (e.target as HTMLElement).dataset.room) goTo(rooms[sel].id);
  };

  return (
    <Dialog
      open
      title={t("rooms.title", { name: parent?.name ?? "" })}
      onClose={close}
      width={640}
      footer={
        <Button disabled={busy || !parent?.dir} onClick={(e) => newRoom(e.clientX, e.clientY)}>
          <Plus size={14} /> {t("rooms.new")}
        </Button>
      }
    >
      {!parent?.dir && <p className="text-sm text-fg-3">{t("rooms.noDir")}</p>}
      {parent?.dir && !rooms.length && <p className="text-sm text-fg-3">{t("rooms.empty")}</p>}
      <div ref={list} className="flex flex-col gap-1 max-h-[60vh] overflow-y-auto" onKeyDown={onKey}>
        {rooms.map((r, i) => {
          const info = r.room!;
          return (
            <div key={r.id} className={cx("flex items-center gap-2 p-2 rounded-md border", i === sel ? "border-signal bg-surface-2" : "border-line")}>
              <button type="button" data-room={r.id} autoFocus={i === 0} onFocus={() => setSel(i)} onClick={() => goTo(r.id)} className="flex-1 min-w-0 flex items-center gap-2 text-left focus-visible:outline-none">
                <span className={cx("size-2 rounded-full shrink-0", DOT[info.status ?? "working"])} aria-hidden />
                <span className="min-w-0">
                  <span className="block text-sm text-fg truncate">{r.name}</span>
                  <span className="flex items-center gap-1 text-2xs text-fg-3 truncate">
                    <GitBranch size={11} /> {info.branch} → {info.base} · {t(`rooms.kind.${info.kind}`)}
                    {info.pr && <> · {info.pr}</>}
                  </span>
                </span>
              </button>
              <select
                aria-label={t("rooms.status")}
                value={info.status ?? "working"}
                onChange={(e) => setRoomStatus(r.id, e.target.value as (typeof STATUSES)[number])}
                className="h-7 px-1 rounded-md bg-bg border border-line text-xs"
              >
                {STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {t(`rooms.st.${s}`)}
                  </option>
                ))}
              </select>
              <Button size="sm" disabled={busy} onClick={(e) => land(r.id, e.clientX, e.clientY)}>
                {t("rooms.landBtn")}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={(e) =>
                  openMenu({
                    x: e.clientX,
                    y: e.clientY,
                    items: [
                      { label: t("rooms.ide"), onSelect: () => void task(() => openInIde(r.id)) },
                      { label: t("rooms.rename"), onSelect: () => void promptDialog(t("rooms.name"), r.name.split(" · ").pop()).then((n) => n?.trim() && renameRoom(r.id, n.trim())) },
                      { label: t("rooms.copyPath"), onSelect: () => void navigator.clipboard.writeText(r.dir ?? "").then(() => toast(t("rooms.pathCopied"))) },
                      ...(r.room?.pr ? [{ label: t("rooms.askReview"), onSelect: () => askReview(r.id) }] : []),
                      { label: t("rooms.unload"), onSelect: () => hibernateWorkspace(r.id) },
                      { type: "separator" },
                      { label: t("common.delete"), danger: true, onSelect: () => void remove(r.id, r.name) },
                    ],
                  })
                }
              >
                ⋯
              </Button>
            </div>
          );
        })}
      </div>
    </Dialog>
  );
}
