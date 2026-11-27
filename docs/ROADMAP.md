# ROADMAP — Fase 1 (visual) em 8 passos

Cada passo = uma rodada (um chat) do Claude Code. No começo de cada rodada: ler `CLAUDE.md`,
este arquivo e `docs/SPEC.md`, dizer o plano em tópicos e parar no fim para revisão.
Ao terminar um passo, marcar aqui `[x]` e anotar o que ficou pendente.

## [x] Passo 1 — Contexto + identidade visual
> Concluído: escolhida a **01B — Neon Ciano** (ver `docs/BRAND.md`).
- `CLAUDE.md`, `docs/ROADMAP.md`, `docs/SPEC.md`.
- 8 direções de identidade no Paper (arquivo "orch"): logo, paleta, tipografia, ícone de app e
  uma amostra de UI (nó de terminal + cabo) em cada.
- **Saída:** Mateus escolhe 1 direção (ou mistura). Registrar em `docs/BRAND.md`.

## [ ] Passo 2 — Design system + esqueleto do projeto
- Refinar a direção escolhida no Paper: tokens (cor claro/escuro, tipo, raios, sombras,
  espaçamento), componentes base (botão, input, badge, menu, tooltip). Mostrar antes de aplicar.
- Confirmar stack (Tauri 2 vs Electron; canvas próprio vs React Flow vs tldraw).
- Scaffold Tauri 2 + React + TS + Vite + Tailwind; tokens em CSS vars; i18n (pt-BR/en);
  registro central de atalhos; store Zustand; tipos do modelo (Workspace, Node, Cable…); mocks.
- git, lint, format, scripts.

## [ ] Passo 3 — Janela principal + canvas infinito
- Sidebar de workspaces (com Hubs), toolbar de ferramentas, canvas com grade, minimapa e
  controles de zoom no canto inferior direito.
- Pan (espaço+arrastar, botão do meio, trackpad), zoom (Ctrl+scroll, pinça), seleção por caixa,
  snap em grade de 20px, inserir nó arrastando retângulo. Teste de 30+ nós a 60 fps.

## [ ] Passo 4 — Nó de terminal + nó de nota
- Terminal: header, nome, ícone, cor, badge de papel, ponto de atenção, botão chat/terminal;
  xterm.js com mock (ou shell local simples).
- Nota: Markdown com modo cru e renderizado (tabelas, código, títulos).
- Mover pelo header, redimensionar, Lift (duplo clique), Blur.

## [ ] Passo 5 — Cabos + demais nós + desenho
- Cabos com física de corda e estilo "circuito"; popover de conexões.
- Nós de Portal (navegador), Árvore de arquivos, Texto, Grupo.
- Ferramentas de desenho (formas, setas, pincel) e atalhos de tecla única.

## [ ] Passo 6 — Visão de chat do terminal
- Threads coloridas, Markdown, tabelas, blocos de código com copiar, Mermaid, cards de arquivo,
  linha "working", divisor chat/shell, badge de não lidas.

## [ ] Passo 7 — Prompt Composer + Command Bar
- Composer flutuante: menções @, # para arquivos, pills de colagem grande, anexos, rascunho.
- Command Bar (Ctrl+P): busca fuzzy, ações globais e contextuais, Ask… / Check… (mock).

## [ ] Passo 8 — Configurações + acabamento
- Telas de Settings (só layout): General, Canvas, Terminal, Notes, File Editor, Agents,
  Notifications, Shortcuts, Link, Toolbar, Data.
- Revisão de acessibilidade (foco, teclado, AA), tema claro/escuro, performance, i18n completo.
- Atualizar SPEC e preparar o plano da Fase 2 (backend real: PTY, persistência, git).
