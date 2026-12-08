/**
 * Loja de skills (Ctrl+Alt+K), com o diretório público do skills.sh como fonte.
 *
 * - Busca: GET https://skills.sh/api/search?q=…  →  { skills: [{ id, source, skillId, name, installs }] }
 * - Auditoria: GET https://skills.sh/api/v1/skills/audit/<owner/repo>/<skill>  →  { audits: [...] }
 *   (análises de terceiros: Gen Agent Trust Hub, Socket, Snyk…)
 * - Instalação: o CLI oficial `skills` (Vercel), com a versão fixada, num terminal VISÍVEL do canvas.
 *   O próprio CLI pergunta em quais agentes instalar.
 *
 * Privacidade: nada vai para a rede até você buscar. A busca manda só o texto digitado.
 * A instalação roda com DO_NOT_TRACK=1, que desliga a telemetria do CLI `skills`.
 * Segurança: tudo que vem da API é tratado como dado não confiável. `source` e `skillId` passam
 * por uma lista branca de caracteres antes de entrar num comando (ver docs/SEGURANCA-INSTALACAO.md).
 */
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { create } from "zustand";
import { AlertTriangle, CheckCircle2, Download, ExternalLink, Search, ShieldAlert, ShieldCheck, ShieldQuestion } from "lucide-react";
import { isTauri } from "@/core/storage";
import { Button, Dialog, cx } from "@/design/ui";
import { toast } from "@/design/ui/Toast";
import { addCommandTerminal } from "@/canvas/controller";
import { detectAgents } from "@/terminals/presets";
import { NODE_DOWNLOAD, isWindowsHost, openOfficial } from "@/terminals/install";
import { useActiveWorkspace } from "@/state/appStore";

const API = "https://skills.sh/api";
/** Versão do CLI `skills` fixada: uma versão nova só entra depois de revisada numa release do ORCH. */
export const SKILLS_CLI = "skills@1.10.1";

export interface SkillHit {
  id: string;
  source: string;
  skillId: string;
  name: string;
  installs: number;
}

export interface SkillAudit {
  provider: string;
  status: string;
  summary?: string;
  riskLevel?: string;
}

// ---------- validação (dados da API são não confiáveis) ----------

const SOURCE_RE = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,99}\/[A-Za-z0-9_.-]{1,100}$/;
const SKILL_RE = /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/;

/** Só deixa passar o que pode ir num comando de shell sem aspas: letras, números e `_ . : - /`. */
export const isSafeSkill = (h: Pick<SkillHit, "source" | "skillId">) =>
  SOURCE_RE.test(h.source) && SKILL_RE.test(h.skillId) && !h.source.includes("..");

/** Remove caracteres de controle (inclusive sequências de escape de terminal) e limita o tamanho. */
export const clean = (v: unknown, max = 300) =>
  (typeof v === "string" ? v : "")
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f-\u009f‪-‮⁦-⁩]/g, " ")
    .slice(0, max);

export function parseSearch(data: unknown): SkillHit[] {
  const list = (data as { skills?: unknown })?.skills;
  if (!Array.isArray(list)) return [];
  return list
    .map((s: Record<string, unknown>) => ({
      id: clean(s.id),
      source: clean(s.source, 201),
      skillId: clean(s.skillId ?? s.name, 128),
      name: clean(s.name, 128),
      installs: typeof s.installs === "number" && Number.isFinite(s.installs) ? s.installs : 0,
    }))
    .filter((h) => h.name && isSafeSkill(h))
    .slice(0, 60);
}

export function parseAudit(data: unknown): SkillAudit[] {
  const list = (data as { audits?: unknown })?.audits;
  if (!Array.isArray(list)) return [];
  return list.slice(0, 10).map((a: Record<string, unknown>) => ({
    provider: clean(a.provider, 60),
    status: clean(a.status, 20).toLowerCase(),
    summary: clean(a.summary, 400) || undefined,
    riskLevel: clean(a.riskLevel, 20).toUpperCase() || undefined,
  }));
}

/** Veredito das auditorias: alguma falhou/alertou → "warn"; nenhuma → "none". */
export function auditVerdict(audits: SkillAudit[] | null): "ok" | "warn" | "none" {
  if (!audits || audits.length === 0) return "none";
  const bad = audits.some((a) => a.status === "fail" || a.status === "warn" || ["MEDIUM", "HIGH", "CRITICAL"].includes(a.riskLevel ?? ""));
  return bad ? "warn" : "ok";
}

/** Comando de instalação. `global` = vale para todos os projetos (-g). */
export function skillInstallCommand(h: Pick<SkillHit, "source" | "skillId">, global: boolean, windows = isWindowsHost()): string {
  if (!isSafeSkill(h)) throw new Error("unsafe skill id");
  const args = `${SKILLS_CLI} add ${h.source} --skill ${h.skillId}${global ? " -g" : ""}`;
  return windows ? `$env:DO_NOT_TRACK='1'; npx.cmd --yes ${args}` : `DO_NOT_TRACK=1 npx --yes ${args}`;
}

// ---------- rede ----------

async function getJson(url: string): Promise<unknown> {
  // No app, pelo plugin HTTP (a API não libera CORS); o escopo permitido é só https://skills.sh/api/*.
  const f = isTauri ? (await import("@tauri-apps/plugin-http")).fetch : window.fetch.bind(window);
  const r = await f(url, { method: "GET", signal: AbortSignal.timeout(12000) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

const searchSkills = async (q: string) => parseSearch(await getJson(`${API}/search?${new URLSearchParams({ q })}`));
const fetchAudit = async (h: SkillHit) =>
  parseAudit(await getJson(`${API}/v1/skills/audit/${encodeURIComponent(h.source)}/${encodeURIComponent(h.skillId)}`));

const pageUrl = (h: SkillHit) => `https://skills.sh/${h.source.split("/").map(encodeURIComponent).join("/")}/${encodeURIComponent(h.skillId)}`;
const repoUrl = (h: SkillHit) => `https://github.com/${h.source.split("/").map(encodeURIComponent).join("/")}`;

const fmt = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${(n / 1e3).toFixed(n >= 1e4 ? 0 : 1)}k` : String(n));

// ---------- UI ----------

export const useSkillStore = create<{ open: boolean }>()(() => ({ open: false }));
export const openSkillStore = () => useSkillStore.setState((s) => ({ open: !s.open }));

const SUGGESTIONS = ["react", "testing", "design", "git", "docs", "security", "python", "database"];

export function SkillStoreHost() {
  const open = useSkillStore((s) => s.open);
  if (!open) return null;
  return <Store />;
}

function Store() {
  const { t } = useTranslation();
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<SkillHit[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [sel, setSel] = useState<SkillHit | null>(null);
  const reqId = useRef(0);
  const close = () => useSkillStore.setState({ open: false });

  const run = async (text: string) => {
    const query = text.trim();
    setQ(text);
    if (query.length < 2) return;
    const id = ++reqId.current;
    setBusy(true);
    setError(false);
    try {
      const r = await searchSkills(query);
      if (id !== reqId.current) return;
      setHits(r);
      setSel(r[0] ?? null);
    } catch {
      if (id === reqId.current) setError(true);
    } finally {
      if (id === reqId.current) setBusy(false);
    }
  };

  return (
    <Dialog open title={t("skillStore.title")} onClose={close} width={920}>
      <p className="text-xs text-fg-3 -mt-1 mb-3">{t("skillStore.subtitle")}</p>
      <form
        className="flex items-center gap-2 h-9 px-2.5 rounded-md bg-bg border border-line focus-within:border-signal"
        onSubmit={(e) => {
          e.preventDefault();
          void run(q);
        }}
      >
        <Search size={14} className="text-fg-3 shrink-0" aria-hidden />
        <input
          autoFocus
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => e.stopPropagation()}
          placeholder={t("skillStore.placeholder")}
          aria-label={t("skillStore.placeholder")}
          className="flex-1 min-w-0 bg-transparent text-sm outline-none"
        />
        <Button size="sm" type="submit" disabled={q.trim().length < 2 || busy}>
          {busy ? t("skillStore.searching") : t("skillStore.search")}
        </Button>
      </form>

      {hits === null && !error && (
        <div className="mt-4">
          <p className="text-xs text-fg-2 mb-2">{t("skillStore.try")}</p>
          <div className="flex flex-wrap gap-1.5">
            {SUGGESTIONS.map((s) => (
              <button key={s} type="button" onClick={() => void run(s)} className="h-7 px-2.5 rounded-sm border border-line text-xs text-fg-2 hover:border-fg-3 hover:text-fg">
                {s}
              </button>
            ))}
          </div>
          <p className="mt-4 text-2xs text-fg-3">{t("skillStore.privacy")}</p>
        </div>
      )}

      {error && <p className="mt-4 text-xs text-danger">{t("skillStore.error")}</p>}

      {hits && !error && (
        <div className="mt-3 grid grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] gap-3 h-[440px]">
          <ul role="listbox" aria-label={t("skillStore.results")} className="overflow-y-auto border border-line-soft rounded-md">
            {hits.length === 0 && <li className="p-3 text-xs text-fg-3">{t("skillStore.empty")}</li>}
            {hits.map((h) => (
              <li key={h.id} role="option" aria-selected={sel?.id === h.id}>
                <button
                  type="button"
                  onClick={() => setSel(h)}
                  className={cx(
                    "w-full px-3 py-2 flex items-center gap-3 text-left border-b border-line-soft hover:bg-surface-2",
                    sel?.id === h.id && "bg-surface-2 shadow-[inset_2px_0_0_var(--orch-accent)]",
                  )}
                >
                  <span className="flex-1 min-w-0">
                    <span className="block truncate text-sm text-fg font-semibold">{h.name}</span>
                    <span className="block truncate text-2xs text-fg-3 font-mono">{h.source}</span>
                  </span>
                  <span className="shrink-0 text-2xs text-fg-3 tabular-nums inline-flex items-center gap-1" title={t("skillStore.installs")}>
                    <Download size={11} aria-hidden /> {fmt(h.installs)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {sel ? <Detail key={sel.id} h={sel} onDone={close} /> : <div />}
        </div>
      )}
    </Dialog>
  );
}

function Detail({ h, onDone }: { h: SkillHit; onDone: () => void }) {
  const { t } = useTranslation();
  const ws = useActiveWorkspace();
  const [audits, setAudits] = useState<SkillAudit[] | null | "loading">("loading");
  const [scope, setScope] = useState<"global" | "workspace">("global");
  const [accept, setAccept] = useState(false);
  const [npm, setNpm] = useState<boolean | null>(null);

  useEffect(() => {
    let alive = true;
    fetchAudit(h)
      .then((a) => alive && setAudits(a))
      .catch(() => alive && setAudits(null));
    void detectAgents().then((f) => alive && setNpm(!!f["npm"]));
    return () => {
      alive = false;
    };
  }, [h]);

  const verdict = audits === "loading" ? null : auditVerdict(audits);
  const needsAccept = verdict === "warn" || verdict === "none";
  const wsDir = ws?.dir?.trim() ?? "";
  const global = scope === "global" || !wsDir;
  const command = skillInstallCommand(h, global);
  const canInstall = verdict !== null && (!needsAccept || accept) && npm !== false;

  const install = () => {
    if (!addCommandTerminal(t("skillStore.nodeTitle", { name: h.name }), command, global ? "" : wsDir)) return;
    toast(t("skillStore.started", { name: h.name }));
    onDone();
  };

  return (
    <div className="min-w-0 overflow-y-auto border border-line-soft rounded-md p-3 flex flex-col gap-3 text-xs">
      <div>
        <h3 className="text-base font-semibold text-fg break-words">{h.name}</h3>
        <p className="text-fg-3 font-mono">{h.source}</p>
        <p className="mt-1 text-fg-2">{t("skillStore.installsN", { n: fmt(h.installs) })}</p>
      </div>

      <section aria-label={t("skillStore.audits")}>
        <h4 className="text-2xs uppercase tracking-wider text-fg-3 mb-1.5">{t("skillStore.audits")}</h4>
        {audits === "loading" && <p className="text-fg-3">{t("skillStore.auditLoading")}</p>}
        {verdict === "none" && (
          <p className="flex gap-1.5 text-fg-2">
            <ShieldQuestion size={14} className="shrink-0 text-fg-3" aria-hidden /> {t("skillStore.auditNone")}
          </p>
        )}
        {Array.isArray(audits) && audits.length > 0 && (
          <ul className="flex flex-col gap-1">
            {audits.map((a, i) => {
              const bad = auditVerdict([a]) === "warn";
              return (
                <li key={i} className="flex gap-1.5" title={a.summary}>
                  {bad ? <ShieldAlert size={14} className="shrink-0 text-danger" aria-hidden /> : <ShieldCheck size={14} className="shrink-0 text-success" aria-hidden />}
                  <span className="min-w-0">
                    <span className="font-semibold text-fg">{a.provider}</span>{" "}
                    <span className={bad ? "text-danger" : "text-fg-3"}>
                      {a.status}
                      {a.riskLevel ? ` · ${a.riskLevel}` : ""}
                    </span>
                    {a.summary && <span className="block text-fg-3 line-clamp-2">{a.summary}</span>}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section>
        <h4 className="text-2xs uppercase tracking-wider text-fg-3 mb-1.5">{t("skillStore.where")}</h4>
        <div role="radiogroup" className="flex flex-col gap-1">
          <label className="flex items-center gap-2">
            <input type="radio" name="scope" className="accent-[var(--orch-accent)]" checked={global} onChange={() => setScope("global")} />
            {t("skillStore.global")}
          </label>
          <label className={cx("flex items-center gap-2", !wsDir && "opacity-50")}>
            <input type="radio" name="scope" className="accent-[var(--orch-accent)]" disabled={!wsDir} checked={!global} onChange={() => setScope("workspace")} />
            <span className="min-w-0 truncate">{wsDir ? t("skillStore.workspace", { dir: wsDir }) : t("skillStore.noWsDir")}</span>
          </label>
        </div>
      </section>

      <section>
        <h4 className="text-2xs uppercase tracking-wider text-fg-3 mb-1.5">{t("skillStore.command")}</h4>
        <code className="block px-2 py-1.5 rounded-sm bg-surface-2 text-2xs font-mono text-fg break-all select-text">{command}</code>
        <p className="mt-1 text-2xs text-fg-3">{t("skillStore.commandHint")}</p>
      </section>

      {npm === false && (
        <p className="flex gap-1.5 text-fg-2">
          <AlertTriangle size={14} className="shrink-0" aria-hidden /> {t("skillStore.needsNode")}
        </p>
      )}

      {needsAccept && verdict !== null && (
        <label className="flex items-start gap-2 p-2 rounded-sm border border-danger/40 bg-danger-soft text-fg">
          <input type="checkbox" className="mt-0.5 accent-[var(--orch-danger)]" checked={accept} onChange={(e) => setAccept(e.target.checked)} />
          <span>{verdict === "warn" ? t("skillStore.acceptWarn") : t("skillStore.acceptNone")}</span>
        </label>
      )}

      <div className="mt-auto flex flex-wrap gap-2">
        {npm === false ? (
          <Button size="sm" variant="primary" onClick={() => openOfficial(NODE_DOWNLOAD)}>
            <ExternalLink size={13} /> {t("terminal.install.getNode")}
          </Button>
        ) : (
          <Button size="sm" variant="primary" disabled={!canInstall} onClick={install}>
            {verdict === "ok" ? <CheckCircle2 size={13} /> : <Download size={13} />} {t("skillStore.install")}
          </Button>
        )}
        <Button size="sm" onClick={() => openOfficial(pageUrl(h))}>
          <ExternalLink size={13} /> skills.sh
        </Button>
        <Button size="sm" onClick={() => openOfficial(repoUrl(h))}>
          <ExternalLink size={13} /> {t("skillStore.code")}
        </Button>
      </div>
    </div>
  );
}
