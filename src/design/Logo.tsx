/**
 * Logo "Rastro" (identidade v2, ver docs/BRAND.md e docs/brand/logo-v2/rastro/).
 *
 * O "o" itálico acelera e deixa dois ecos; o ponto quadrado é o único elemento colorido e
 * usa o accent escolhido pelo usuário. As cores vêm dos tokens, então a logo acompanha o tema
 * claro/escuro e o accent em tempo real.
 *
 * - `variant="full"`: com os ecos (a partir de ~20 px de altura).
 * - `variant="small"`: corte pequeno, sem ecos, para menos de 48 px de largura.
 * - `bg`: cor do que está atrás da logo. O miolo do "o" e o contorno que separa os ecos são
 *   pintados com ela (padrão: fundo da janela).
 */

const O = (x: number) =>
  `M${x} 40h36a46 46 0 0 1 46 46v22a46 46 0 0 1-46 46h-36a46 46 0 0 1-46-46v-22a46 46 0 0 1 46-46z`;

export function RastroMark({
  variant = "full",
  height = 22,
  bg = "var(--orch-bg)",
  className,
  title,
}: {
  variant?: "full" | "small";
  height?: number;
  bg?: string;
  className?: string;
  /** Texto para leitores de tela. Sem título, a logo é decorativa. */
  title?: string;
}) {
  const a11y = title ? { role: "img", "aria-label": title } : { "aria-hidden": true };
  if (variant === "small") {
    return (
      <svg viewBox="150 20 180 154" height={height} width={(height * 180) / 154} className={className} {...a11y}>
        <g transform="skewX(-12)">
          <path fill="var(--orch-fg)" d={O(198)} />
          <path fill={bg} d="M216 60a20 20 0 0 0-20 20v34a20 20 0 0 0 40 0v-34a20 20 0 0 0-20-20z" />
          <rect x="290" y="118" width="36" height="36" fill="var(--orch-accent)" />
        </g>
      </svg>
    );
  }
  return (
    <svg viewBox="23 20 291 154" height={height} width={(height * 291) / 154} className={className} {...a11y}>
      <g transform="skewX(-12)" stroke={bg} strokeWidth="6" paintOrder="stroke">
        <path fill="var(--orch-echo)" d={O(122)} />
        <path fill="var(--orch-fg-3)" d={O(160)} />
        <path fill="var(--orch-fg)" d={O(198)} />
        <path fill={bg} stroke="none" d="M216 64a17 17 0 0 0-17 17v32a17 17 0 0 0 34 0v-32a17 17 0 0 0-17-17z" />
        <rect x="290" y="124" width="30" height="30" fill="var(--orch-accent)" stroke="none" />
      </g>
    </svg>
  );
}
