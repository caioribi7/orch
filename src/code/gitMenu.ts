/** Menu do branch (botão do branch na árvore): commit, pull, push/publicar, fetch, branches, stash, LFS. */
import i18n from "@/core/i18n";
import { confirmDialog, openMenu, promptDialog, type MenuItem } from "@/design/ui";
import { toast } from "@/design/ui/Toast";
import { git } from "./git";

const t = (k: string, o?: Record<string, unknown>) => i18n.t(k, o ?? {});

export async function gitMenu(root: string, x: number, y: number, refresh: () => void) {
  const [branchesOut, upstream] = await Promise.all([
    git(root, "branch", "--format=%(refname:short)").catch(() => ""),
    git(root, "rev-parse", "--abbrev-ref", "--symbolic-full-name", "@{u}").then(() => true, () => false),
  ]);
  const current = (await git(root, "branch", "--show-current").catch(() => "")).trim();
  const branches = branchesOut.split("\n").map((b) => b.trim()).filter((b) => b && b !== current);
  const go = (label: string, ...args: string[]) => async () => {
    try {
      const out = await git(root, ...args);
      toast(out.trim().split("\n").pop() || label);
    } catch (e) {
      toast(String((e as Error).message ?? e));
    }
    refresh();
  };
  const ask = (label: string, build: (v: string) => string[]) => async () => {
    const v = (await promptDialog(label))?.trim();
    if (v) await go(label, ...build(v))();
  };
  const items: MenuItem[] = [
    { type: "label", label: current || "HEAD" },
    {
      label: t("code.git.commitAll"),
      onSelect: () => void ask(t("code.git.message"), (m) => ["commit", "-am", m])(),
    },
    { label: t("code.git.pull"), onSelect: () => void go("pull", "pull", "--ff-only")() },
    upstream
      ? { label: t("code.git.push"), onSelect: () => void go("push", "push")() }
      : { label: t("code.git.publish"), onSelect: () => void go("publish", "push", "-u", "origin", current)() },
    { label: t("code.git.fetch"), onSelect: () => void go("fetch", "fetch", "--all", "--prune")() },
    { type: "separator" },
    { label: t("code.git.newBranch"), onSelect: () => void ask(t("code.git.newBranch"), (b) => ["switch", "-c", b])() },
    { label: t("code.git.merge"), onSelect: () => void ask(t("code.git.mergePrompt"), (b) => ["merge", b])() },
    { label: t("code.git.stash"), onSelect: () => void go("stash", "stash", "push", "-u")() },
    { label: t("code.git.stashPop"), onSelect: () => void go("stash pop", "stash", "pop")() },
    { label: t("code.git.lfsPull"), onSelect: () => void go("lfs", "lfs", "pull")() },
  ];
  if (branches.length) {
    items.push({ type: "separator" }, { type: "label", label: t("code.git.checkout") });
    for (const b of branches.slice(0, 15))
      items.push({
        label: b,
        onSelect: () =>
          void (async () => {
            const dirty = (await git(root, "status", "--porcelain").catch(() => "")).trim();
            if (dirty && !(await confirmDialog(t("code.git.dirtyCheckout"), {}))) return;
            await go(b, "switch", b)();
          })(),
      });
  }
  openMenu({ x, y, items });
}
