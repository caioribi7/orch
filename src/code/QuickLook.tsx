/**
 * Quick Look: prévia rápida de um arquivo (Espaço numa linha da árvore) e detalhes de commit.
 * Montado uma vez no App: um Dialog dentro do nó ficaria preso ao `transform` do canvas.
 */
import { useEffect, useState } from "react";
import { create } from "zustand";
import { useTranslation } from "react-i18next";
import { Dialog } from "@/design/ui";
import { allowAsset, fileUrl } from "@/notes/noteStore";
import { extOf } from "@/canvas/bodies";
import { basename, git, readFile } from "./git";

type Look = { kind: "file"; path: string } | { kind: "commit"; root: string; hash: string };
const useLook = create<{ look: Look | null }>()(() => ({ look: null }));

export const quickLook = (path: string) => useLook.setState({ look: { kind: "file", path } });
export const showCommit = (root: string, hash: string) => useLook.setState({ look: { kind: "commit", root, hash } });

const IMG = ["png", "jpg", "jpeg", "gif", "webp", "svg", "bmp", "ico"];

function Body({ look }: { look: Look }) {
  const [text, setText] = useState<string | null>(null);
  const img = look.kind === "file" && IMG.includes(extOf(look.path));
  useEffect(() => {
    let alive = true;
    if (img && look.kind === "file") {
      void allowAsset(look.path).then(() => alive && setText(""));
      return () => {
        alive = false;
      };
    }
    const p = look.kind === "file" ? readFile(look.path) : git(look.root, "show", "--stat", "--patch", "--no-color", look.hash);
    p.then((r) => {
      const s = r ?? "";
      if (alive) setText(s.length > 200_000 ? `${s.slice(0, 200_000)}\n…` : s);
    }).catch((e) => alive && setText(String(e?.message ?? e)));
    return () => {
      alive = false;
    };
  }, [look, img]);
  if (img && look.kind === "file") return text === null ? null : <img src={fileUrl(look.path)} alt={basename(look.path)} className="max-h-[70vh] mx-auto object-contain" />;
  return <pre className="max-h-[70vh] overflow-auto text-[11px] leading-4 font-mono whitespace-pre select-text">{text ?? "…"}</pre>;
}

export function QuickLookHost() {
  const { t } = useTranslation();
  const look = useLook((s) => s.look);
  if (!look) return null;
  const title = look.kind === "file" ? basename(look.path) : t("code.commitDetails", { hash: look.hash });
  return (
    <Dialog open title={title} onClose={() => useLook.setState({ look: null })} width={860}>
      <Body look={look} />
    </Dialog>
  );
}
