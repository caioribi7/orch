/**
 * Esquemas de cores do terminal.
 *
 * - "orch-dark" / "orch-light": a identidade v2 (Mono).
 * - Paletas públicas conhecidas (créditos em docs/CREDITOS-TEMAS.md). São só valores de cor.
 * - Importados pelo usuário (iTerm2 `.itermcolors` e Ghostty), salvos em ~/.orch/themes.json.
 *
 * "Sistema" (padrão de cada terminal) usa o par claro/escuro escolhido, seguindo o tema do app.
 */
import type { ITheme } from "@xterm/xterm";

export interface TermScheme {
  id: string;
  name: string;
  dark: boolean;
  theme: ITheme;
  imported?: boolean;
}

const ANSI = [
  "black", "red", "green", "yellow", "blue", "magenta", "cyan", "white",
  "brightBlack", "brightRed", "brightGreen", "brightYellow", "brightBlue", "brightMagenta", "brightCyan", "brightWhite",
] as const;

/** Monta um tema a partir de: fundo, texto, cursor, seleção e as 16 cores ANSI (separadas por espaço). */
function s(id: string, name: string, dark: boolean, bg: string, fg: string, cursor: string, sel: string, ansi: string): TermScheme {
  const c = ansi.trim().split(/\s+/);
  if (c.length !== 16) throw new Error(`tema ${id}: esperava 16 cores, veio ${c.length}`);
  const theme: ITheme = { background: bg, foreground: fg, cursor, cursorAccent: bg, selectionBackground: sel };
  ANSI.forEach((k, i) => (theme[k] = c[i]));
  return { id, name, dark, theme };
}

export const BUILTIN_SCHEMES: TermScheme[] = [
  s("orch-dark", "ORCH Mono (escuro)", true, "#0a0a0a", "#ededed", "#ffffff", "#ffffff33",
    "#1c1c1c #ff453a #2bd576 #ffd23f #2f6bff #ff2d87 #5ac8fa #bdbdbd #6b6b6b #ff6961 #5be39a #ffe066 #6b93ff #ff6aa9 #8ad9fb #ffffff"),
  s("orch-light", "ORCH Mono (claro)", false, "#ffffff", "#111111", "#000000", "#00000022",
    "#111111 #d70015 #0e7a3e #9a6b00 #1f55e0 #d1105f #0071a4 #6b6b6b #8f8f8f #e5333f #13964d #b88400 #3d6df0 #e0337a #0089c7 #000000"),
  s("dracula", "Dracula", true, "#282a36", "#f8f8f2", "#f8f8f2", "#44475a",
    "#21222c #ff5555 #50fa7b #f1fa8c #bd93f9 #ff79c6 #8be9fd #f8f8f2 #6272a4 #ff6e6e #69ff94 #ffffa5 #d6acff #ff92df #a4ffff #ffffff"),
  s("nord", "Nord", true, "#2e3440", "#d8dee9", "#d8dee9", "#434c5e",
    "#3b4252 #bf616a #a3be8c #ebcb8b #81a1c1 #b48ead #88c0d0 #e5e9f0 #4c566a #bf616a #a3be8c #ebcb8b #81a1c1 #b48ead #8fbcbb #eceff4"),
  s("solarized-dark", "Solarized Dark", true, "#002b36", "#839496", "#93a1a1", "#073642",
    "#073642 #dc322f #859900 #b58900 #268bd2 #d33682 #2aa198 #eee8d5 #002b36 #cb4b16 #586e75 #657b83 #839496 #6c71c4 #93a1a1 #fdf6e3"),
  s("solarized-light", "Solarized Light", false, "#fdf6e3", "#657b83", "#586e75", "#eee8d5",
    "#073642 #dc322f #859900 #b58900 #268bd2 #d33682 #2aa198 #eee8d5 #002b36 #cb4b16 #586e75 #657b83 #839496 #6c71c4 #93a1a1 #fdf6e3"),
  s("gruvbox-dark", "Gruvbox Dark", true, "#282828", "#ebdbb2", "#ebdbb2", "#504945",
    "#282828 #cc241d #98971a #d79921 #458588 #b16286 #689d6a #a89984 #928374 #fb4934 #b8bb26 #fabd2f #83a598 #d3869b #8ec07c #ebdbb2"),
  s("gruvbox-light", "Gruvbox Light", false, "#fbf1c7", "#3c3836", "#3c3836", "#d5c4a1",
    "#fbf1c7 #cc241d #98971a #d79921 #458588 #b16286 #689d6a #7c6f64 #928374 #9d0006 #79740e #b57614 #076678 #8f3f71 #427b58 #3c3836"),
  s("one-dark", "One Dark", true, "#282c34", "#abb2bf", "#528bff", "#3e4451",
    "#282c34 #e06c75 #98c379 #e5c07b #61afef #c678dd #56b6c2 #abb2bf #5c6370 #e06c75 #98c379 #e5c07b #61afef #c678dd #56b6c2 #ffffff"),
  s("one-light", "One Light", false, "#fafafa", "#383a42", "#526fff", "#e5e5e6",
    "#383a42 #e45649 #50a14f #c18401 #4078f2 #a626a4 #0184bc #a0a1a7 #4f525e #e06c75 #98c379 #e5c07b #61afef #c678dd #56b6c2 #ffffff"),
  s("monokai", "Monokai", true, "#272822", "#f8f8f2", "#f8f8f0", "#49483e",
    "#272822 #f92672 #a6e22e #f4bf75 #66d9ef #ae81ff #a1efe4 #f8f8f2 #75715e #f92672 #a6e22e #f4bf75 #66d9ef #ae81ff #a1efe4 #f9f8f5"),
  s("tokyo-night", "Tokyo Night", true, "#1a1b26", "#c0caf5", "#c0caf5", "#33467c",
    "#15161e #f7768e #9ece6a #e0af68 #7aa2f7 #bb9af7 #7dcfff #a9b1d6 #414868 #f7768e #9ece6a #e0af68 #7aa2f7 #bb9af7 #7dcfff #c0caf5"),
  s("tokyo-night-day", "Tokyo Night Day", false, "#e1e2e7", "#3760bf", "#3760bf", "#b6bfe2",
    "#e9e9ed #f52a65 #587539 #8c6c3e #2e7de9 #9854f1 #007197 #6172b0 #a1a6c5 #f52a65 #587539 #8c6c3e #2e7de9 #9854f1 #007197 #3760bf"),
  s("catppuccin-mocha", "Catppuccin Mocha", true, "#1e1e2e", "#cdd6f4", "#f5e0dc", "#585b70",
    "#45475a #f38ba8 #a6e3a1 #f9e2af #89b4fa #f5c2e7 #94e2d5 #bac2de #585b70 #f38ba8 #a6e3a1 #f9e2af #89b4fa #f5c2e7 #94e2d5 #a6adc8"),
  s("catppuccin-macchiato", "Catppuccin Macchiato", true, "#24273a", "#cad3f5", "#f4dbd6", "#5b6078",
    "#494d64 #ed8796 #a6da95 #eed49f #8aadf4 #f5bde6 #8bd5ca #b8c0e0 #5b6078 #ed8796 #a6da95 #eed49f #8aadf4 #f5bde6 #8bd5ca #a5adcb"),
  s("catppuccin-frappe", "Catppuccin Frappé", true, "#303446", "#c6d0f5", "#f2d5cf", "#626880",
    "#51576d #e78284 #a6d189 #e5c890 #8caaee #f4b8e4 #81c8be #b5bfe2 #626880 #e78284 #a6d189 #e5c890 #8caaee #f4b8e4 #81c8be #a5adce"),
  s("catppuccin-latte", "Catppuccin Latte", false, "#eff1f5", "#4c4f69", "#dc8a78", "#acb0be",
    "#5c5f77 #d20f39 #40a02b #df8e1d #1e66f5 #ea76cb #179299 #acb0be #6c6f85 #d20f39 #40a02b #df8e1d #1e66f5 #ea76cb #179299 #bcc0cc"),
  s("rose-pine", "Rosé Pine", true, "#191724", "#e0def4", "#524f67", "#403d52",
    "#26233a #eb6f92 #31748f #f6c177 #9ccfd8 #c4a7e7 #ebbcba #e0def4 #6e6a86 #eb6f92 #31748f #f6c177 #9ccfd8 #c4a7e7 #ebbcba #e0def4"),
  s("rose-pine-moon", "Rosé Pine Moon", true, "#232136", "#e0def4", "#56526e", "#44415a",
    "#393552 #eb6f92 #3e8fb0 #f6c177 #9ccfd8 #c4a7e7 #ea9a97 #e0def4 #6e6a86 #eb6f92 #3e8fb0 #f6c177 #9ccfd8 #c4a7e7 #ea9a97 #e0def4"),
  s("rose-pine-dawn", "Rosé Pine Dawn", false, "#faf4ed", "#575279", "#9893a5", "#dfdad9",
    "#f2e9e1 #b4637a #286983 #ea9d34 #56949f #907aa9 #d7827e #575279 #9893a5 #b4637a #286983 #ea9d34 #56949f #907aa9 #d7827e #575279"),
  s("everforest-dark", "Everforest Dark", true, "#2d353b", "#d3c6aa", "#d3c6aa", "#475258",
    "#475258 #e67e80 #a7c080 #dbbc7f #7fbbb3 #d699b6 #83c092 #d3c6aa #475258 #e67e80 #a7c080 #dbbc7f #7fbbb3 #d699b6 #83c092 #d3c6aa"),
  s("everforest-light", "Everforest Light", false, "#fdf6e3", "#5c6a72", "#5c6a72", "#e6e2cc",
    "#5c6a72 #f85552 #8da101 #dfa000 #3a94c5 #df69ba #35a77c #dfddc8 #5c6a72 #f85552 #8da101 #dfa000 #3a94c5 #df69ba #35a77c #dfddc8"),
  s("kanagawa", "Kanagawa", true, "#1f1f28", "#dcd7ba", "#c8c093", "#2d4f67",
    "#16161d #c34043 #76946a #c0a36e #7e9cd8 #957fb8 #6a9589 #c8c093 #727169 #e82424 #98bb6c #e6c384 #7fb4ca #938aa9 #7aa89f #dcd7ba"),
  s("ayu-dark", "Ayu Dark", true, "#0b0e14", "#bfbdb6", "#e6b450", "#273747",
    "#01060e #ea6c73 #7fd962 #f9af4f #53bdfa #cda1fa #90e1c6 #c7c7c7 #686868 #f07178 #aad94c #ffb454 #59c2ff #d2a6ff #95e6cb #ffffff"),
  s("ayu-mirage", "Ayu Mirage", true, "#1f2430", "#cccac2", "#ffcc66", "#33415e",
    "#171b24 #ed8274 #87d96c #facc6e #6dcbfa #dabafa #90e1c6 #c7c7c7 #686868 #f28779 #d5ff80 #ffd173 #73d0ff #dfbfff #95e6cb #ffffff"),
  s("ayu-light", "Ayu Light", false, "#fcfcfc", "#5c6166", "#ffaa33", "#d1e4f4",
    "#000000 #ea6c6d #6cbf43 #eca944 #3199e1 #9e75c7 #46ba94 #bababa #686868 #f07171 #86b300 #f2ae49 #399ee6 #a37acc #4cbf99 #d1d1d1"),
  s("github-dark", "GitHub Dark", true, "#0d1117", "#e6edf3", "#2f81f7", "#264f78",
    "#484f58 #ff7b72 #3fb950 #d29922 #58a6ff #bc8cff #39c5cf #b1bac4 #6e7681 #ffa198 #56d364 #e3b341 #79c0ff #d2a8ff #56d4dd #ffffff"),
  s("github-light", "GitHub Light", false, "#ffffff", "#1f2328", "#0969da", "#b6e3ff",
    "#24292f #cf222e #116329 #4d2d00 #0969da #8250df #1b7c83 #6e7781 #57606a #a40e26 #1a7f37 #633c01 #218bff #a475f9 #3192aa #8c959f"),
  s("night-owl", "Night Owl", true, "#011627", "#d6deeb", "#80a4c2", "#1d3b53",
    "#011627 #ef5350 #22da6e #addb67 #82aaff #c792ea #21c7a8 #ffffff #575656 #ef5350 #22da6e #ffeb95 #82aaff #c792ea #7fdbca #ffffff"),
  s("material", "Material", true, "#263238", "#eeffff", "#ffcc00", "#546e7a",
    "#000000 #f07178 #c3e88d #ffcb6b #82aaff #c792ea #89ddff #ffffff #546e7a #f07178 #c3e88d #ffcb6b #82aaff #c792ea #89ddff #ffffff"),
  s("palenight", "Palenight", true, "#292d3e", "#a6accd", "#ffcc00", "#444267",
    "#292d3e #f07178 #c3e88d #ffcb6b #82aaff #c792ea #89ddff #d0d0d0 #434758 #ff8b92 #ddffa7 #ffe585 #9cc4ff #e1acff #a3f7ff #ffffff"),
  s("tomorrow-night", "Tomorrow Night", true, "#1d1f21", "#c5c8c6", "#c5c8c6", "#373b41",
    "#1d1f21 #cc6666 #b5bd68 #f0c674 #81a2be #b294bb #8abeb7 #c5c8c6 #969896 #cc6666 #b5bd68 #f0c674 #81a2be #b294bb #8abeb7 #ffffff"),
  s("tomorrow", "Tomorrow", false, "#ffffff", "#4d4d4c", "#4d4d4c", "#d6d6d6",
    "#000000 #c82829 #718c00 #eab700 #4271ae #8959a8 #3e999f #ffffff #8e908c #c82829 #718c00 #eab700 #4271ae #8959a8 #3e999f #4d4d4c"),
  s("oceanic-next", "Oceanic Next", true, "#1b2b34", "#c0c5ce", "#c0c5ce", "#4f5b66",
    "#1b2b34 #ec5f67 #99c794 #fac863 #6699cc #c594c5 #5fb3b3 #c0c5ce #65737e #ec5f67 #99c794 #fac863 #6699cc #c594c5 #5fb3b3 #d8dee9"),
  s("snazzy", "Snazzy", true, "#282a36", "#eff0eb", "#97979b", "#34353e",
    "#282a36 #ff5c57 #5af78e #f3f99d #57c7ff #ff6ac1 #9aedfe #f1f1f0 #686868 #ff5c57 #5af78e #f3f99d #57c7ff #ff6ac1 #9aedfe #eff0eb"),
  s("synthwave-84", "Synthwave '84", true, "#262335", "#ffffff", "#ff7edb", "#463465",
    "#262335 #fe4450 #72f1b8 #fede5d #03edf9 #ff7edb #03edf9 #ffffff #614d85 #fe4450 #72f1b8 #fede5d #03edf9 #ff7edb #03edf9 #ffffff"),
  s("zenburn", "Zenburn", true, "#3f3f3f", "#dcdccc", "#73635a", "#21322f",
    "#4d4d4d #705050 #60b48a #f0dfaf #506070 #dc8cc3 #8cd0d3 #dcdccc #709080 #dca3a3 #c3bf9f #e0cf9f #94bff3 #ec93d3 #93e0e3 #ffffff"),
  s("cobalt2", "Cobalt2", true, "#193549", "#ffffff", "#f0cc09", "#18354f",
    "#000000 #ff0000 #38de21 #ffe50a #1460d2 #ff005d #00bbbb #bbbbbb #555555 #f40e17 #3bd01d #edc809 #5555ff #ff55ff #6ae3fa #ffffff"),
  s("horizon", "Horizon", true, "#1c1e26", "#e0e0e0", "#6c6f93", "#2e303e",
    "#16161c #e95678 #29d398 #fab795 #26bbd9 #ee64ac #59e1e3 #d5d8da #5b5858 #ec6a88 #3fdaa4 #fbc3a7 #3fc4de #f075b5 #6be4e6 #d5d8da"),
  s("nightfox", "Nightfox", true, "#192330", "#cdcecf", "#cdcecf", "#2b3b51",
    "#393b44 #c94f6d #81b29a #dbc074 #719cd6 #9d79d6 #63cdcf #dfdfe0 #575860 #d16983 #8ebaa4 #e0c989 #86abdc #baa1e2 #7ad5d6 #e4e4e5"),
];

// ---------- importação ----------

const hex2 = (n: number) => Math.round(Math.min(1, Math.max(0, n)) * 255).toString(16).padStart(2, "0");

function slug(name: string) {
  return name.toLowerCase().normalize("NFD").replace(/[^\w]+/g, "-").replace(/^-|-$/g, "");
}

/** Luminância aproximada para decidir se o tema é escuro. */
export function isDarkColor(hex: string): boolean {
  const m = /^#?([0-9a-f]{6})/i.exec(hex);
  if (!m) return true;
  const n = parseInt(m[1]!, 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 128;
}

/** iTerm2 `.itermcolors` (XML plist com componentes 0..1). */
export function parseItermColors(name: string, xml: string): TermScheme | null {
  const doc = new DOMParser().parseFromString(xml, "application/xml");
  const root = doc.querySelector("plist > dict");
  if (!root) return null;
  const colors: Record<string, string> = {};
  const kids = Array.from(root.children);
  for (let i = 0; i < kids.length - 1; i++) {
    if (kids[i]!.tagName !== "key" || kids[i + 1]!.tagName !== "dict") continue;
    const comp: Record<string, number> = {};
    const d = Array.from(kids[i + 1]!.children);
    for (let j = 0; j < d.length - 1; j += 2) comp[d[j]!.textContent ?? ""] = parseFloat(d[j + 1]!.textContent ?? "0");
    if ("Red Component" in comp) {
      colors[kids[i]!.textContent ?? ""] = `#${hex2(comp["Red Component"]!)}${hex2(comp["Green Component"] ?? 0)}${hex2(comp["Blue Component"] ?? 0)}`;
    }
  }
  const bg = colors["Background Color"];
  const fg = colors["Foreground Color"];
  if (!bg || !fg) return null;
  const theme: ITheme = {
    background: bg,
    foreground: fg,
    cursor: colors["Cursor Color"] ?? fg,
    cursorAccent: bg,
    selectionBackground: colors["Selection Color"] ?? `${fg}44`,
  };
  ANSI.forEach((k, i) => {
    const c = colors[`Ansi ${i} Color`];
    if (c) theme[k] = c;
  });
  return { id: `imp-${slug(name)}`, name, dark: isDarkColor(bg), theme, imported: true };
}

/** Ghostty: linhas `chave = valor`, com `palette = N=#rrggbb`. */
export function parseGhostty(name: string, text: string): TermScheme | null {
  const theme: ITheme = {};
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq < 0) continue;
    const key = line.slice(0, eq).trim();
    const val = line.slice(eq + 1).trim();
    const color = (v: string) => (v.startsWith("#") ? v : `#${v}`);
    if (key === "palette") {
      const m = /^(\d+)\s*=\s*#?([0-9a-fA-F]{6})/.exec(val);
      const k = m && ANSI[Number(m[1])];
      if (k) theme[k] = `#${m[2]}`;
    } else if (key === "background") theme.background = color(val);
    else if (key === "foreground") theme.foreground = color(val);
    else if (key === "cursor-color") theme.cursor = color(val);
    else if (key === "selection-background") theme.selectionBackground = color(val);
  }
  if (!theme.background || !theme.foreground) return null;
  theme.cursor ??= theme.foreground;
  theme.cursorAccent = theme.background;
  return { id: `imp-${slug(name)}`, name, dark: isDarkColor(theme.background), theme, imported: true };
}

/** Decide o formato pelo conteúdo/extensão. */
export function parseThemeFile(fileName: string, contents: string): TermScheme | null {
  const name = fileName.replace(/\.(itermcolors|conf|ghostty)$/i, "");
  if (/\.itermcolors$/i.test(fileName) || contents.includes("<plist")) return parseItermColors(name, contents);
  return parseGhostty(name, contents);
}
