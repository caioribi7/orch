# BRAND — identidade visual do ORCH

Arquivo no Paper: "orch" → página "Identidade — 8 direções".

## 🔄 Em andamento: v2 — Mono (08/12/2026)
Mateus quis algo mais minimalista. Das 4 direções da página "Identidade v2 — minimalista"
(Âmbar, Cobalto, Cobre, Mono) a escolhida foi a **04 — Mono**: só preto e branco, Geist (wordmark)
+ Geist Mono (interface), cantos quase retos, estado mostrado por peso e contorno.

| Papel | Hex |
|---|---|
| Fundo | `#000000` |
| Superfície | `#111111` |
| Linha | `#2A2A2A` |
| Apagado | `#8F8F8F` |
| Texto | `#FFFFFF` |
| **Accent** | escolhido pelo usuário (padrão: branco) |

**Accent configurável (implementar no código):** em Configurações → Geral (ou Aparência), o usuário
escolhe a cor de accent: Branco (padrão), Vermelho, Azul, Rosa, Verde (e Custom). O accent é o único
ponto de cor da interface: foco, seleção, cabos, nó em destaque, ponto de atenção e o "slot" de cor
da logo. Vira um token (`--accent` + `--accent-fg` para o texto em cima dele) que troca em tempo real;
cada preset precisa de uma variante para o tema claro que passe AA.

### ✅ Logo v2: **F — Rastro** (escolhida em 08/12/2026)
Página no Paper: **"★ Identidade v2 — Rastro"** (logo, versões, ícone e accent, cores e tipografia,
aplicação no app). Exploração completa (8 ideias × Nano Banana, GPT e SVG) em "Logo v2 — Mono".

- **Ideia:** o "o." acelera e deixa rastro. O "o" é um retângulo bem arredondado, largo e itálico
  (inclinação de 12°); dois ecos atrás (`#8F8F8F` e `#4A4A4A`) separados por um contorno da cor do
  fundo; o ponto quadrado é o **único elemento em accent**. Base: imagem do GPT Image 2.6,
  redesenhada em vetor.
- **Wordmark:** `orch` em Archivo Black Italic, largura 125 (OFL). Precisa ser convertido em
  contornos antes da versão final dos arquivos.
- **Versões:** fundo escuro (ecos `#4A4A4A`/`#8F8F8F`), fundo claro (ecos `#CFCFCF`/`#8F8F8F`, "o"
  preto), uma cor (ecos na mesma cor, separados pelo contorno) e corte pequeno sem ecos para menos
  de 48 px.
- **Tipografia da UI:** Geist (interface) e Geist Mono (terminal, rótulos).
- **Accents:** Branco (padrão) `#FFFFFF` · Vermelho `#FF3B30` · Azul `#2F6BFF` · Rosa `#FF2D87` ·
  Verde `#2BD576`.
- **Arquivos:** `docs/brand/logo-v2/rastro/` (símbolo escuro, claro e corte pequeno).
- **Falta:** wordmark em contornos, `export_variants` (favicon .ico, ícones de app por SO), tema
  claro completo e checagem AA de cada accent.

## ✅ Escolhida: 01B — Neon Ciano (27/11/2026)
Estrutura da direção 01 (símbolo `>_` numa moldura, wordmark `orch_` em JetBrains Mono 800,
nós de terminal escuros com cabo de corda) com a paleta Neon Ciano.

| Papel | Hex |
|---|---|
| Fundo | `#0B0A10` |
| Canvas | `#0F0D15` |
| Superfície / nó | `#16131E` / `#14111B` |
| Linha / linha fraca | `#2E2840` / `#221D30` |
| Texto | `#F6F2FF` |
| Texto 2 | `#C2BCD6` |
| Apagado (lilás) | `#8A82A3` |
| **Magenta** (marca, destaque, Lead, moldura do símbolo, `_`) | `#FF3EA5` |
| **Ciano** (cabos, sucesso, chevron `>`, cursor, papéis secundários) | `#2EE6FF` |
| Atenção (ponto de espera) | `#FFD23F` |

Tipo: JetBrains Mono (800 títulos, 400 texto). Ícone: moldura escura com `>_` magenta/ciano;
16–32px usa bloco ciano sólido com `>_` preto.

Pendente para o passo 2: derivar o **tema claro** dessa paleta (magenta/ciano escurecidos para
passar AA no branco) e validar contraste do texto apagado.

## Histórico
Mateus gostou da estrutura da 01 (Fósforo) mas não do verde. Foram feitas 3 variações de cor:

| Versão | Fundo | Cores de marca | Papel das cores |
|---|---|---|---|
| **01A — Brasa & Cobalto** | `#0A0A0D` | laranja `#FF6B1A`, amarelo `#FFC629`, cobalto `#3D6BFF` | laranja = destaque/Lead; amarelo = cursor/sucesso; cobalto = cabos, moldura do símbolo, papéis secundários |
| **01B — Neon Ciano** | `#0B0A10` | magenta `#FF3EA5`, ciano `#2EE6FF` | magenta = destaque; ciano = cabos/sucesso |
| **01C — Papel Violeta** (clara) | `#FFFFFF` | violeta `#5B2EFF`, coral `#FF5A45` | violeta = destaque/cabos; coral = cursor/atenção |

Neutros da 01A: superfície `#14141A`, nó `#121218`, linha `#2A2A35`, texto `#F5F3EE`,
texto 2 `#B4B4C2`, apagado `#7C7C8C`, atenção `#FF3B5C`.

Outras direções exploradas (referência): 02 Sinal, 03 Editorial, 04 Painel.
A 05 Marítimo ficou incompleta (interrompida quando a 01 foi escolhida).

## Próximo
- Fechar a cor (uma das 01A/B/C ou mistura) → gerar tokens claro + escuro no passo 2.
- Toda direção precisa de par claro/escuro: as versões escuras ganham um tema claro derivado, e a 01C um tema escuro.
