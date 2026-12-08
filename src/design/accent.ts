/**
 * Accent: a única cor da interface Mono (ver docs/BRAND.md).
 *
 * O usuário escolhe um preset (Branco, Vermelho, Azul, Rosa, Verde) ou um hex próprio em
 * Configurações → Geral. Cada preset tem uma variante para o tema claro que passa AA
 * (≥ 4.5:1 sobre branco); "Branco" vira tinta preta no claro.
 * `applyAccent` escreve os tokens --orch-accent* / --orch-signal* no <html>, em tempo real.
 */

export type AccentPreset = "white" | "red" | "blue" | "pink" | "green";
/** Preset ou um hex `#rrggbb` próprio. */
export type AccentPref = AccentPreset | `#${string}`;

export const ACCENT_PRESETS: { id: AccentPreset; dark: string; light: string }[] = [
  { id: "white", dark: "#FFFFFF", light: "#000000" },
  { id: "red", dark: "#FF3B30", light: "#D70015" },
  { id: "blue", dark: "#2F6BFF", light: "#1F55E0" },
  { id: "pink", dark: "#FF2D87", light: "#D1105F" },
  { id: "green", dark: "#2BD576", light: "#0E7A3E" },
];

export const DEFAULT_ACCENT: AccentPreset = "white";

const HEX = /^#[0-9a-f]{6}$/i;

export const isCustomAccent = (a: string | undefined): a is `#${string}` => !!a && HEX.test(a);

/** Cor efetiva do accent para o tema atual. */
export function accentColor(pref: string | undefined, theme: "dark" | "light"): string {
  if (isCustomAccent(pref)) return pref.toUpperCase();
  const p = ACCENT_PRESETS.find((x) => x.id === pref) ?? ACCENT_PRESETS[0]!;
  return p[theme];
}

/** Luminância relativa (WCAG) de um #rrggbb. */
function luminance(hex: string): number {
  const ch = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const [r, g, b] = ch.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Texto em cima do accent: preto ou branco, o que tiver mais contraste. */
export function onAccent(hex: string): string {
  const l = luminance(hex);
  return (l + 0.05) / 0.05 >= 1.05 / (l + 0.05) ? "#000000" : "#FFFFFF";
}

export function applyAccent(pref: string | undefined, theme: "dark" | "light") {
  const c = accentColor(pref, theme);
  const st = document.documentElement.style;
  const towards = theme === "dark" ? "#000000" : "#FFFFFF";
  st.setProperty("--orch-accent", c);
  st.setProperty("--orch-accent-hover", `color-mix(in srgb, ${c} 82%, ${towards})`);
  st.setProperty("--orch-accent-soft", `color-mix(in srgb, ${c} ${theme === "dark" ? 14 : 10}%, transparent)`);
  st.setProperty("--orch-on-accent", onAccent(c));
}
