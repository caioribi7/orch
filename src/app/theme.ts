/** Tema: "system" segue o sistema operacional; o resultado vai para <html data-theme>. */
import { useEffect, useSyncExternalStore } from "react";
import { useApp } from "@/state/appStore";
import { applyAccent } from "@/design/accent";

const mq = typeof window !== "undefined" ? window.matchMedia("(prefers-color-scheme: light)") : null;

function subscribe(cb: () => void) {
  mq?.addEventListener("change", cb);
  return () => mq?.removeEventListener("change", cb);
}

export function useResolvedTheme(): "dark" | "light" {
  const pref = useApp((s) => s.ui.theme);
  const systemLight = useSyncExternalStore(subscribe, () => mq?.matches ?? false);
  return pref === "system" ? (systemLight ? "light" : "dark") : pref;
}

export function useApplyTheme() {
  const theme = useResolvedTheme();
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme;
  }, [theme]);
  // Accent (a única cor da interface): muda junto com o tema, porque cada preset tem variante clara.
  const accent = useApp((s) => s.ui.accent);
  useEffect(() => applyAccent(accent, theme), [accent, theme]);
  // Material dos nós e estilo da seleção (Configurações → Canvas) também viram atributos do <html>.
  const material = useApp((s) => s.ui.nodeMaterial ?? "opaque");
  const selection = useApp((s) => s.ui.selectionStyle ?? "dashed");
  useEffect(() => {
    document.documentElement.dataset.nodeMaterial = material;
    document.documentElement.dataset.selection = selection;
  }, [material, selection]);
}
