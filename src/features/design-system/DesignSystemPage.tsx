/** Página do design system (Mod+Alt+D): cores, tipografia, componentes e atalhos. */
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ArrowLeft, Bell, Plus, Trash2 } from "lucide-react";
import { SHORTCUTS, type ShortcutGroup, formatCombo, keysFor } from "@/core/shortcuts";
import { Badge, Button, Field, IconButton, Input, Kbd, Tabs, Textarea, confirmDialog, openMenu, toast } from "@/design/ui";

type Tab = "colors" | "type" | "components" | "shortcuts";

const COLORS: { group: string; tokens: string[] }[] = [
  { group: "surface", tokens: ["bg", "canvas", "surface", "surface-2", "surface-3", "node", "line", "line-soft", "grid"] },
  { group: "text", tokens: ["fg", "fg-2", "fg-3"] },
  { group: "brand", tokens: ["accent", "accent-hover", "accent-soft", "signal", "signal-soft", "attention", "danger"] },
];

const TYPE = [
  ["display", "text-display font-bold tracking-tight"],
  ["xl", "text-xl font-bold"],
  ["lg", "text-lg font-semibold"],
  ["base", "text-base"],
  ["sm", "text-sm"],
  ["xs", "text-xs"],
  ["2xs", "text-2xs uppercase tracking-wider"],
] as const;

export function DesignSystemPage({ onBack }: { onBack: () => void }) {
  const { t } = useTranslation();
  const [tab, setTab] = useState<Tab>("colors");
  return (
    <div className="flex-1 overflow-y-auto bg-canvas">
      <div className="max-w-5xl mx-auto px-8 py-8 flex flex-col gap-6">
        <div className="flex items-start gap-4">
          <IconButton label={t("designSystem.back")} onClick={onBack}>
            <ArrowLeft size={18} />
          </IconButton>
          <div>
            <h1 className="text-xl font-bold">
              {t("designSystem.title")}
              <span className="text-accent">.</span>
            </h1>
            <p className="text-sm text-fg-3 mt-1">{t("designSystem.subtitle")}</p>
          </div>
        </div>
        <Tabs
          value={tab}
          onChange={setTab}
          tabs={(["colors", "type", "components", "shortcuts"] as Tab[]).map((id) => ({ id, label: t(`designSystem.tabs.${id}`) }))}
        >
          {tab === "colors" && <Colors />}
          {tab === "type" && <Type />}
          {tab === "components" && <Components />}
          {tab === "shortcuts" && <Shortcuts />}
        </Tabs>
      </div>
    </div>
  );
}

function Colors() {
  return (
    <div className="flex flex-col gap-6">
      {COLORS.map((g) => (
        <section key={g.group}>
          <h2 className="text-2xs uppercase tracking-wider text-fg-3 mb-2">{g.group}</h2>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(140px,1fr))] gap-3">
            {g.tokens.map((tk) => (
              <div key={tk} className="rounded-md border border-line overflow-hidden bg-surface">
                <div className="h-16 border-b border-line-soft" style={{ background: `var(--orch-${tk})` }} />
                <div className="px-2.5 py-2 text-xs">
                  <div className="font-semibold">{tk}</div>
                  <div className="text-fg-3 text-2xs">--orch-{tk}</div>
                </div>
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

function Type() {
  return (
    <div className="flex flex-col gap-4">
      {TYPE.map(([name, cls]) => (
        <div key={name} className="flex items-baseline gap-6 border-b border-line-soft pb-3">
          <span className="w-16 text-2xs text-fg-3">{name}</span>
          <span className={cls}>ORCH rege agentes 0123 {"{ }"} →</span>
        </div>
      ))}
    </div>
  );
}

function Components() {
  const { t } = useTranslation();
  return (
    <div className="grid grid-cols-2 gap-6">
      <section className="flex flex-col gap-3 p-4 rounded-lg bg-surface border border-line-soft">
        <div className="flex flex-wrap gap-2">
          <Button variant="primary">
            <Plus size={14} /> primary
          </Button>
          <Button variant="signal">signal</Button>
          <Button>secondary</Button>
          <Button variant="ghost">ghost</Button>
          <Button variant="danger">danger</Button>
          <Button disabled>disabled</Button>
        </div>
        <div className="flex flex-wrap gap-2 items-center">
          <Button size="sm" variant="primary">sm</Button>
          <IconButton label="IconButton" shortcut="Ctrl+K">
            <Bell size={16} />
          </IconButton>
          <IconButton label="active" active>
            <Bell size={16} />
          </IconButton>
          <Kbd>Ctrl</Kbd>
          <Kbd>K</Kbd>
        </div>
        <div className="flex flex-wrap gap-2">
          <Badge>neutral</Badge>
          <Badge tone="accent">accent</Badge>
          <Badge tone="signal">signal</Badge>
          <Badge tone="attention">attention</Badge>
          <Badge tone="danger">danger</Badge>
        </div>
      </section>
      <section className="flex flex-col gap-3 p-4 rounded-lg bg-surface border border-line-soft">
        <Field label="Input" hint="hint">
          {({ id, describedBy }) => <Input id={id} aria-describedby={describedBy} placeholder="placeholder" />}
        </Field>
        <Field label="Textarea">{({ id }) => <Textarea id={id} />}</Field>
        <div className="flex gap-2">
          <Button onClick={() => toast("Toast", { label: t("common.undo"), run: () => {} })}>Toast</Button>
          <Button onClick={() => void confirmDialog("Confirm?", { danger: true })}>Confirm</Button>
          <Button
            onClick={(e) => {
              const r = e.currentTarget.getBoundingClientRect();
              openMenu({
                x: r.left,
                y: r.bottom + 4,
                items: [
                  { label: t("common.edit"), onSelect: () => {} },
                  { type: "separator" },
                  { label: t("common.delete"), icon: <Trash2 size={14} />, danger: true, onSelect: () => {} },
                ],
              });
            }}
          >
            Menu
          </Button>
        </div>
      </section>
    </div>
  );
}

function Shortcuts() {
  const { t } = useTranslation();
  const groups: ShortcutGroup[] = ["app", "workspace", "canvas", "terminal", "tools"];
  return (
    <div className="grid grid-cols-2 gap-6">
      {groups.map((g) => (
        <section key={g}>
          <h2 className="text-2xs uppercase tracking-wider text-fg-3 mb-2">{t(`shortcuts.group.${g}`)}</h2>
          <dl className="flex flex-col">
            {SHORTCUTS.filter((s) => s.group === g).map((s) => (
              <div key={s.id} className="flex items-center justify-between gap-3 py-1.5 border-b border-line-soft text-sm">
                <dt className="text-fg-2">{t(`shortcuts.desc.${s.id.replace(/\d$/, "N")}`, { n: s.id.match(/\d$/)?.[0] })}</dt>
                <dd className="flex gap-1">
                  {keysFor(s.id).map((k) => (
                    <Kbd key={k}>{formatCombo(k)}</Kbd>
                  ))}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
    </div>
  );
}
