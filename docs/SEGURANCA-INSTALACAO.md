# Segurança: instalar agentes pelo ORCH

O Quick Start de um terminal oferece instalar os CLIs de agente que faltam (Claude Code, Codex,
OpenCode, Gemini CLI, Copilot CLI). Instalar software é uma das coisas mais sensíveis que um app
pode fazer. Este documento registra o que pode dar errado e o que o ORCH faz em cada caso.
Código: `src/terminals/install.ts` e `src/terminals/QuickStart.tsx`.

## Fontes (verificadas em 08/12/2026, nas páginas oficiais)

| Agente | Fonte | Comando | Preço |
|---|---|---|---|
| Claude Code | instalador nativo da Anthropic, recomendado na doc oficial (o pacote npm está obsoleto) | Windows: `irm https://claude.ai/install.ps1 \| iex` · macOS/Linux: `curl -fsSL https://claude.ai/install.sh \| bash` | pago (Claude Pro/Max ou API) |
| Codex | npm `@openai/codex` (OpenAI) | `npm install -g @openai/codex` | pago (ChatGPT Plus+ ou chave de API) |
| OpenCode | npm `opencode-ai` (projeto oficial) | `npm install -g opencode-ai` | grátis (modelos gratuitos ou chave própria) |
| Gemini CLI | npm `@google/gemini-cli` (Google) | `npm install -g @google/gemini-cli` | grátis (cota diária com conta Google) |
| Copilot CLI | npm `@github/copilot` (GitHub), Node 22+ | `npm install -g @github/copilot` | plano grátis (Copilot Free, com limite) |

Docs oficiais usadas: code.claude.com/docs/en/setup · developers.openai.com/codex/cli ·
opencode.ai · github.com/google-gemini/gemini-cli · docs.github.com/copilot/how-tos/copilot-cli.

## Ameaças e respostas

| Risco | O que o ORCH faz |
|---|---|
| **Catálogo trocado** (alguém altera a lista de onde baixar) | O catálogo fica no código-fonte, sem lista remota. Mudar uma fonte exige um commit revisado e uma release assinada. |
| **Typosquatting** (pacote com nome parecido e malicioso) | Nomes de pacote exatos e com escopo da empresa (`@openai/`, `@google/`, `@github/`). O usuário não digita o nome. |
| **Script remoto adulterado** (Claude Code) | Só HTTPS, no domínio oficial `claude.ai`, e é exatamente o método que a Anthropic documenta. O risco restante é o mesmo de seguir a doc oficial à mão: depende da segurança do site da Anthropic. |
| **Execução escondida** | Nada roda em segundo plano. O comando aparece inteiro antes, e o clique em "Instalar neste terminal" é o consentimento. Depois ele roda num terminal visível do canvas, onde dá para ler a saída, responder perguntas e cancelar com Ctrl+C. |
| **Elevação de privilégio** | O ORCH nunca usa `sudo`/administrador. Se o npm global exigir permissão (Linux com Node do sistema), o erro aparece no terminal e o usuário decide o que fazer. |
| **Política de execução do PowerShell** | No Windows usa `npm.cmd` em vez de `npm` (o `npm.ps1` é bloqueado quando a política é restrita). Não mexe na política do usuário. |
| **Injeção de comando** | O comando é uma constante do catálogo, sem nenhum pedaço vindo do usuário, de um agente ou da rede. |
| **Agente pedir para instalar outro** | Instalar só acontece por clique na interface. Não existe comando `orch install` na ORCH Bridge, então um agente não consegue disparar instalação. |
| **PATH sequestrado na detecção** | Depois de instalar, a detecção também olha pastas comuns de instalação (`~/.local/bin`, `%APPDATA%\npm`…), mas **depois** do PATH, então elas nunca passam na frente de um executável do PATH. São só caminhos absolutos dentro do usuário ou do sistema. |
| **Preço enganoso** | O selo usa texto ("grátis", "plano grátis", "pago"), não só cor, e vem com uma frase explicando o que é preciso. O botão "Site oficial" leva à página da empresa, porque preços mudam. |
| **Node.js ausente** | Sem npm, o ORCH não tenta baixar Node sozinho: mostra o link oficial (nodejs.org) e para por aí. |

## O que fica de fora de propósito
- Atualizar ou desinstalar agentes (cada CLI tem o seu método; o Claude Code se atualiza sozinho).
- Instalar por gerenciadores de pacote do sistema (winget, Homebrew, apt): variam demais por máquina.
- Verificar checksums por conta própria: o npm já confere a integridade de cada pacote com o hash
  publicado no registro. No instalador nativo do Claude Code, a verificação é a que a Anthropic
  faz no próprio script.

---

# Segurança: loja de skills (skills.sh)

A loja (`Ctrl+Alt+K`, ou o botão de blocos na barra) busca no diretório público
[skills.sh](https://skills.sh) e instala com o CLI oficial `skills` da Vercel.
Código: `src/features/SkillStore.tsx`. Testes: `src/features/skillStore.test.ts`.

Uma skill é um conjunto de instruções em Markdown (às vezes com scripts) que o agente segue.
**Por isso, uma skill maliciosa pode mandar o agente rodar comandos.** Quem escreve as skills são
terceiros, não a Vercel nem o ORCH.

## APIs usadas (públicas, sem conta)
- `GET https://skills.sh/api/search?q=<texto>`: busca, com nome, `owner/repo` e número de instalações.
- `GET https://skills.sh/api/v1/skills/audit/<owner/repo>/<skill>`: auditorias de terceiros
  (Gen Agent Trust Hub, Socket, Snyk…). É a mesma API que o próprio CLI `skills` consulta.

## Ameaças e respostas

| Risco | O que o ORCH faz |
|---|---|
| **Injeção de comando pela API** (um nome de skill como `x; curl …\|sh`) | `owner/repo` e o id da skill passam por uma lista branca (`A-Z a-z 0-9 _ . : - /`, primeiro caractere alfanumérico, sem `..`). Item fora disso nem aparece na lista. `skillInstallCommand` lança erro se receber algo inseguro. Há teste cobrindo os casos. |
| **Sequências de escape / texto invertido** nos nomes e resumos | Caracteres de controle e de direção (bidi) são trocados por espaço e os textos têm tamanho máximo. O React escapa o HTML. |
| **Skill maliciosa** | A loja mostra as auditorias antes de instalar. Se alguma apontar risco (`warn`/`fail` ou risco médio/alto/crítico) ou se **não houver auditoria**, o botão Instalar só libera depois de marcar uma confirmação explícita. Links para a página no skills.sh e para o código no GitHub. |
| **CLI comprometido numa versão nova** | A versão do CLI fica fixada (`skills@1.10.1`). Uma versão nova só entra numa release do ORCH depois de revisada. |
| **Telemetria** (o ORCH promete zero) | Nada vai para a rede até você buscar. A busca manda só o texto digitado. A instalação roda com `DO_NOT_TRACK=1`, que desliga a telemetria do CLI `skills` (conferido no código do CLI 1.10.1). Efeito colateral: as instalações feitas pelo ORCH não entram no contador do skills.sh. |
| **App acessando qualquer site** | O plugin HTTP do Tauri só tem permissão para `https://skills.sh/api/*` (`src-tauri/capabilities/default.json`). Qualquer outra URL é recusada pelo próprio Tauri. |
| **Execução escondida** | Igual à instalação de agentes: o comando aparece inteiro, roda num terminal novo e visível do canvas, e o CLI pergunta em quais agentes instalar. Dá para cancelar com Ctrl+C. |
| **Escopo** | Por padrão instala global (`-g`, vale para todos os projetos). Dá para escolher "só neste workspace", e aí roda na pasta do workspace. |
