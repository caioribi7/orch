# BRAND — identidade visual do ORCH

Arquivo no Paper: "orch" → página "Identidade — 8 direções".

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
