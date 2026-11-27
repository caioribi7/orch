/**
 * Temas de terminal disponíveis: os prontos + os importados (~/.orch/themes.json).
 * Importar lê uma pasta escolhida pelo usuário; nada precisa reiniciar.
 */
import { invoke } from "@tauri-apps/api/core";
import { create } from "zustand";
import { isTauri, readJson, writeJson } from "@/core/storage";
import type { TerminalConfig } from "@/core/model";
import { useApp } from "@/state/appStore";
import { BUILTIN_SCHEMES, type TermScheme, parseThemeFile } from "./themes";

export const useThemes = create<{ imported: TermScheme[] }>()(() => ({ imported: [] }));

export async function loadImportedThemes() {
  const raw = await readJson<{ version: 1; schemes: TermScheme[] }>("themes.json");
  if (raw && Array.isArray(raw.schemes)) useThemes.setState({ imported: raw.schemes.filter((x) => x?.id && x.theme) });
}

export const allSchemes = (): TermScheme[] => [...BUILTIN_SCHEMES, ...useThemes.getState().imported];

/** Importa todos os temas reconhecidos de uma pasta. Devolve quantos entraram. */
export async function importThemesFrom(dir: string): Promise<number> {
  if (!isTauri) return 0;
  const files = await invoke<[string, string][]>("read_theme_dir", { dir });
  const parsed = files.map(([name, text]) => parseThemeFile(name, text)).filter((x): x is TermScheme => !!x);
  if (!parsed.length) return 0;
  const byId = new Map(useThemes.getState().imported.map((x) => [x.id, x]));
  for (const p of parsed) byId.set(p.id, p);
  const imported = [...byId.values()];
  useThemes.setState({ imported });
  await writeJson("themes.json", { version: 1, schemes: imported });
  return parsed.length;
}

/** Tema efetivo de um terminal, considerando "Sistema" e o tema claro/escuro do app. */
export function resolveScheme(
  cfg: Pick<TerminalConfig, "theme"> | undefined,
  light = document.documentElement.dataset.theme === "light",
): TermScheme {
  const all = allSchemes();
  const ui = useApp.getState().ui;
  const id = !cfg?.theme || cfg.theme === "system" ? (light ? ui.termLight : ui.termDark) : cfg.theme;
  return all.find((x) => x.id === id) ?? all.find((x) => x.id === (light ? "orch-light" : "orch-dark"))!;
}
