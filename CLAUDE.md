# ORCH — contexto para o Claude Code

ORCH é um app desktop open source (MIT), 100% gratuito, para orquestrar agentes de IA de
programação (Claude Code, Codex, OpenCode, Gemini CLI…) numa tela infinita. O ORCH não traz
agente próprio: abre PTYs e roda os CLIs que o usuário já tem.

Inspirado na ideia do Maestri (proprietário), mas com identidade 100% própria:
**nunca copiar assets, textos, ícones, screenshots ou código do Maestri.** Usar sempre o
vocabulário do ORCH (tabela abaixo).

## Princípios
- Multiplataforma: Windows, Linux e macOS no mesmo código.
- Sem paywall, sem conta, zero telemetria. Tudo local em `~/.orch/` (JSON + Markdown legíveis).
- Performance: canvas com 30+ nós a 60 fps.
- Acessibilidade: foco visível, teclado, contraste AA.
- Atalhos num registro central (remapeável). Textos da UI em i18n (pt-BR e en).
- Commits pequenos e frequentes. Antes de cada etapa grande, plano em poucos tópicos.
- O dono do projeto (Mateus) é estudante de ADS: explicar decisões técnicas com clareza, sem enrolar.

## Stack (proposta, confirmar no passo 2)
Tauri 2 (Rust) · React + TypeScript + Vite · xterm.js (+ WebGL) · portable-pty ·
Zustand · Tailwind + tokens próprios (claro/escuro) · canvas próprio (CSS transforms + SVG).

## Vocabulário
| Conceito | ORCH |
|---|---|
| Projeto | Workspace |
| Agrupador de workspaces | Hub |
| Agente gerente | Lead |
| Grupo de terminais tipo chat | Squad |
| Cópia isolada / worktree | Branch Room ("Room") |
| Paleta de comandos | Command Bar |
| Layout salvo | Blueprint |
| Pasta de notas com abas | Binder |
| Assistente que resume | Digest (LLM local opcional) |
| Protocolo remoto | ORCH Link |
| Servidor headless | ORCH Server |
| App de celular | ORCH Mobile |

## Onde está o quê
- `docs/ROADMAP.md` — os 8 passos até o app completo (uma rodada de Claude Code cada) e o status.
- `docs/SPEC.md` — todas as funcionalidades, cada uma com o passo em que entra.
- `docs/BRAND.md` — direções de identidade visual e a escolhida.
- `docs/passos/` — plano detalhado de cada passo.
- Paper: arquivo "orch" (https://app.paper.design/file/01M8DG76X6C1PSJC3MTC2SRKMH) com as identidades.

## Fase atual
O app completo é construído em **8 passos** (`docs/ROADMAP.md`). Cada passo entrega visual +
funcionamento real. O plano detalhado do passo em andamento fica em `docs/passos/PASSO-N.md`.
Identidade atual: **v2 Mono + logo Rastro**, com accent escolhido pelo usuário (`docs/BRAND.md`).
