/**
 * Digest (Ctrl+Shift+O): assistente opcional que lê os terminais e resume, usando um LLM LOCAL
 * (Ollama, ou qualquer servidor com a mesma API /api/generate). Nada vai para a nuvem.
 * - Resumir um agente; perguntar "o que o X está fazendo?";
 * - avisar (notificação com resumo) quando um agente termina, se ligado em Configurações.
 */
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { create } from "zustand";
import { Sparkles } from "lucide-react";
import type { Id } from "@/core/model";
import { Button, Dialog } from "@/design/ui";
import { useApp } from "@/state/appStore";
import { useCanvas } from "@/state/canvasStore";
import { renderMarkdown } from "@/notes/markdown";
import { debugBuffer, useTerminals } from "@/terminals/sessions";
import { openSettings } from "./Settings";

export const DIGEST_DEFAULT = { enabled: false, url: "http://localhost:11434", model: "llama3.2", notifyOnFinish: false };
const cfg = () => ({ ...DIGEST_DEFAULT, ...useApp.getState().ui.digest });

export async function llm(prompt: string): Promise<string> {
  const c = cfg();
  const r = await fetch(`${c.url.replace(/\/+$/, "")}/api/generate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ model: c.model, prompt, stream: false }),
  });
  if (!r.ok) throw new Error(`${r.status} ${await r.text().catch(() => "")}`.trim());
  return String(((await r.json()) as { response?: string }).response ?? "").trim();
}

const tail = (id: Id, n = 120) => debugBuffer(id).slice(-n).join("\n");
const lang = () => (useApp.getState().ui.locale === "en" ? "English" : "Brazilian Portuguese");

export const summarize = (title: string, id: Id) =>
  llm(`You watch an AI coding agent named "${title}" in a terminal. Below is the end of its terminal output.\nIn ${lang()}, give: 1) what it did, in 2-3 short bullets; 2) whether it is waiting for the user; 3) the next step. Be brief.\n\n---\n${tail(id)}`);

/** Notifica com resumo quando um agente termina (atenção liga). */
export function startDigestWatcher() {
  return useTerminals.subscribe((s, prev) => {
    const c = cfg();
    if (!c.enabled || !c.notifyOnFinish) return;
    for (const [id, st] of Object.entries(s.status)) {
      if (!st.attention || prev.status[id]?.attention) continue;
      const title = useCanvas.getState().canvases[st.wsId]?.doc.nodes[id]?.title ?? "Agent";
      void summarize(title, id)
        .then(async (body) => {
          const n = await import("@tauri-apps/plugin-notification");
          if (await n.isPermissionGranted()) n.sendNotification({ title: `ORCH Digest · ${title}`, body: body.slice(0, 300) });
        })
        .catch(() => {});
    }
  });
}

export const useDigest = create<{ open: boolean }>()(() => ({ open: false }));
export const toggleDigest = () => useDigest.setState((s) => ({ open: !s.open }));

export function DigestHost() {
  return useDigest((s) => s.open) ? <DigestPanel /> : null;
}

function DigestPanel() {
  const { t } = useTranslation();
  const enabled = useApp((s) => s.ui.digest?.enabled);
  const wsId = useApp((s) => s.activeWorkspaceId);
  const nodes = useCanvas((s) => (wsId ? s.canvases[wsId]?.doc.nodes : undefined));
  const terms = Object.values(nodes ?? {}).filter((n) => n.kind === "terminal");
  const [out, setOut] = useState("");
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useState("");
  const close = () => useDigest.setState({ open: false });

  const run = async (f: () => Promise<string>) => {
    setBusy(true);
    setOut("");
    try {
      setOut(await f());
    } catch (e) {
      setOut(`${t("digest.error")}\n\n\`${String((e as Error).message ?? e)}\``);
    } finally {
      setBusy(false);
    }
  };
  const ask = () =>
    run(() =>
      llm(
        `Answer in ${lang()}, briefly, using only the terminal outputs below.\nQuestion: ${q}\n\n${terms.map((n) => `### ${n.title}\n${tail(n.id, 60)}`).join("\n\n")}`,
      ),
    );

  return (
    <Dialog open title={t("digest.title")} onClose={close} width={600}>
      {!enabled ? (
        <div className="flex flex-col gap-3 text-sm text-fg-2">
          <p>{t("digest.off")}</p>
          <Button variant="signal" onClick={() => (close(), openSettings("digest"))}>
            {t("digest.setup")}
          </Button>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap gap-1">
            {terms.map((n) => (
              <Button key={n.id} size="sm" disabled={busy} onClick={() => void run(() => summarize(n.title, n.id))}>
                <Sparkles size={12} /> {n.title}
              </Button>
            ))}
            {!terms.length && <p className="text-sm text-fg-3">{t("routines.noTerminals")}</p>}
          </div>
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (q.trim()) void ask();
            }}
          >
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("digest.ask")} aria-label={t("digest.ask")} className="flex-1 h-9 px-2 rounded-md bg-bg border border-line text-sm outline-none focus:border-signal" />
            <Button type="submit" disabled={busy || !q.trim()}>
              {t("digest.askBtn")}
            </Button>
          </form>
          <div className="min-h-24 max-h-[45vh] overflow-y-auto rounded-md bg-bg p-3 text-sm" aria-live="polite">
            {busy ? <p className="text-signal animate-pulse">{t("digest.thinking")}</p> : out ? <div className="orch-md" dangerouslySetInnerHTML={{ __html: renderMarkdown(out) }} /> : <p className="text-fg-3">{t("digest.hint")}</p>}
          </div>
        </div>
      )}
    </Dialog>
  );
}
