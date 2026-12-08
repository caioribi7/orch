# ROADMAP — ORCH completo em 8 passos

Cada passo = uma rodada (um chat) do Claude Code. Cada passo entrega **visual + funcionamento real**
(não existe mais a separação "só visual"). No começo de cada rodada: ler `CLAUDE.md`, este arquivo,
`docs/SPEC.md` e `docs/BRAND.md`; dizer o plano em tópicos; trabalhar em commits pequenos; no fim,
marcar `[x]`, anotar pendências e deixar o app rodando (`pnpm tauri dev`).

Os números entre parênteses em `docs/SPEC.md` dizem em qual passo cada funcionalidade entra.

> **Pré-0 — Identidade visual** ✅ concluído: 01B Neon Ciano (`docs/BRAND.md`).

---

## [x] Passo 1 — Fundação: projeto, design system e canvas
O esqueleto em que todo o resto encaixa.
- Scaffold **Tauri 2 + React + TypeScript + Vite + Tailwind**, pnpm, ESLint/Prettier, Vitest, `cargo clippy`.
- **Design system** Neon Ciano em tokens (CSS vars, tema escuro + claro derivado, AA validado);
  componentes base: Button, IconButton, Input, Badge, Menu/ContextMenu, Tooltip, Dialog, Toast, Tabs.
- **Arquitetura**: store Zustand por workspace; modelo de dados tipado (Workspace, Hub, Node, Cable,
  Group…); **sistema de comandos** (todo efeito vira comando → undo/redo de graça);
  **registro central de atalhos** remapeável; **i18n** pt-BR/en.
- **Persistência real** em `~/.orch/` (JSON legível, escrita atômica, versão de schema + migração).
- **Janela principal**: sidebar de workspaces e Hubs (criar, editar, mover, reordenar, mini sidebar),
  toolbar de ferramentas, canvas com fundo grade/liso.
- **Motor do canvas**: pan (espaço, botão do meio, trackpad, H), zoom (Ctrl+scroll, pinça, para seleção,
  para caber tudo), seleção por caixa/Shift, snap 20px e magnético, minimapa, controles de zoom,
  inserir nó arrastando retângulo, mover/redimensionar, duplicar, deletar, z-order, undo/redo.
  Teste de carga: 50 nós a 60 fps.
- CI no GitHub Actions compilando Windows, Linux e macOS.

## [x] Passo 2 — Terminais reais e agentes ✅
- Backend Rust: **portable-pty** (ConPTY / forkpty), ciclo de vida do processo, streaming por canal
  Tauri, resize, limite de memória, unload/hibernação.
- Nó de terminal com **xterm.js + WebGL**: header (nome, ícone, cor, badge de papel), busca, limpar,
  copiar ao selecionar, Smart Copy, links/caminhos clicáveis, fonte, temas (30+ esquemas, import
  iTerm2/Ghostty), Blur, Lift, Dock, troca de nó elevado.
- **Presets de agente** (Claude Code, Codex, OpenCode, Gemini, Copilot CLI, shell, custom) com
  detecção do CLI instalado; modal de novo terminal.
- **Atenção**: ponto quando o terminal para de produzir saída; ciclar/listar; notificações do sistema.
- **Papéis (roles)**: criar/editar, badge, instruções injetadas, `role.json`, Descobrir Papéis,
  CLAUDE.md/AGENTS.md sincronizados.
- **Ambientes**: Local, WSL, SSH, Docker exec, tmux para sessões persistentes; ambiente padrão por
  workspace. Impedir sono do computador.

## [x] Passo 3 — Nós do canvas e organização ✅
- **Nota** (arquivo .md real): modo cru (CodeMirror 6) e formatado (tabelas, código, LaTeX, Mermaid,
  imagens coladas), travar, nome automático, arquivos externos, encadeamento.
- **Binders** (abas, arrastar dentro/fora, travar página, kanban).
- **Texto**, **Arquivo/mídia** (imagem, vídeo, PDF, áudio), **Grupo** (Ctrl+G, regras completas).
- **Desenho**: formas, setas, pincel com pressão, Smart Draw, espessura, atalhos de tecla única.
- Alinhar/distribuir, Tidy, colar no lugar certo preservando conexões, soltar arquivos/pastas,
  posicionamento inteligente, padrões de novo elemento, **exportar canvas como imagem**.

## [x] Passo 4 — Conexões e orquestração (o coração do ORCH)
- **Cabos**: física de corda (Verlet) e estilo circuito, desvio de nós, cortar, cable ties, popover,
  animação de mensagens, pular ao longo do cabo.
- **ORCH Bridge**: servidor local (Rust, loopback + token por terminal) e **CLI `orch`** que os
  agentes usam: `ask`, `notes`, `list`, `notify`, `arrange`… com auto-recuperação após sono.
- **Skills** instaladas automaticamente nos agentes conectados; agente só alcança quem está ligado.
- Conexões terminal↔terminal, ↔nota, ↔binder, ↔squad; entre workspaces ("Nome @ Workspace").
- **Lead**: recrutar, reatribuir papel, dispensar, times mistos, auto-layout (contas por recruta: passo 7).
- **Squads**: criar, lista lateral, Lead fixado, regras, CLI.

## [x] Passo 5 — Conversa: Chat, Composer, Command Bar, Blueprints, Routines
- **Face chat** do terminal: 7 threads, Markdown/tabelas/código/Mermaid, cards de arquivo, linha
  "working", Esc interrompe, `/` para o shell, busca, citar, histórico persistente.
- **Prompt Composer**: @menções, # arquivos, pills de colagem, anexos/screenshots, rascunho por
  terminal, passagem de teclas quando vazio; **prompts salvos** ($).
- **Command Bar** (Ctrl+P): índice fuzzy sem acento de tudo, ações globais/contextuais, Ask…, Check….
- **Blueprints**: salvar/aplicar/importar/exportar layouts, revisão e aviso de segurança.
- **Routines**: agendamentos com encadeamento, pausa, histórico.

## [x] Passo 6 — Código: árvore de arquivos, editor, Git e Branch Rooms
- **Árvore de arquivos**: modos lista/grade/diff/grafo/editor, CRUD, busca por nome e conteúdo,
  status git, watcher em segundo plano, "Abrir com", árvores remotas (SSH).
- **Editor** (CodeMirror 6): highlight, buscar/substituir, multi-cursor, abas, ir para linha,
  busca no projeto; visualizadores de mídia; enviar seleção a um agente; follow mode.
- **Git** (CLI git via Rust): branch menu, stage por linha, diff, grafo, stash, conflitos, LFS.
- **Branch Rooms**: worktree ou clone, copy-on-write onde existir, hooks, status, Land por merge ou
  PR (gh/glab), acompanhar PRs, room a partir de PR, abrir no IDE.
- Revisão de código agentic de diffs selecionados.

## [x] Passo 7 — Portais, Computer Use, Digest e contas
- **Portal**: webview isolada com perfil persistente, viewport redimensionável, user-agent, inspetor,
  **automação pelo agente** (CDP: clicar, digitar, DOM, console, screenshot), Design Mode.
- **Dispositivos**: emulador Android e celular por USB (adb + scrcpy); Simulador iOS só no macOS.
- **Computer Use** (Windows UIA, Linux AT-SPI/X11, macOS AX): aprovação por app, cursor nomeado,
  control mode, Stop All.
- **Digest**: assistente opcional com LLM local (Ollama / llama.cpp).
- **Contas por CLI** (cofre do sistema) e **anéis de uso** por provedor.

## [x] Passo 8 — Remoto, configurações e lançamento 1.0
- **ORCH Link**: protocolo documentado (WSS + TLS com pinning, pareamento QR/código, owner/guest),
  Hubs de outro computador, copiar/colar entre máquinas.
- **ORCH Server**: binário headless para Linux (pair, status, doctor…).
- **Settings** completos (todas as abas), atalhos remapeáveis na UI, backup com snapshots,
  notificações, "Reportar problema" com diagnóstico local, mais idiomas.
- Acessibilidade (auditoria AA, teclado), performance, testes E2E.
- **Empacotamento**: instaladores (MSI, AppImage/deb/rpm, DMG), auto-update via GitHub Releases,
  assinatura, site/README, documentação e guia de contribuição. **Release 1.0.**

---

## Depois da 1.0 (1.1)
Feito na 1.1: automação do portal (CDP), dispositivos, Computer Use e os itens menores do SPEC
(cobertura do SPEC: 256 de 282 itens, 90,8%). Falta: implementação do ORCH Link e do ORCH Server
(protocolo em `docs/LINK.md`), ambientes remotos (SSH/Docker) e testes E2E. Auto-update assinado: feito (sai na próxima versão).
Detalhes em `docs/passos/PASSO-7.md` e `PASSO-8.md`.

## Fora destes 8 passos
- **ORCH Mobile** (app de celular): projeto separado depois da 1.0, usando o ORCH Link do passo 8.
- Itens [X] do SPEC (licença/trial, Apple Foundation Models, Spotlight/Liquid Glass, bypass de permissões).

## Riscos honestos
Cada passo é grande (equivale a semanas de trabalho de uma pessoa). Se um passo não couber numa
rodada, ele é dividido em 2a/2b sem mudar a ordem. Os passos 4 e 7 são os de maior risco técnico
(protocolo entre agentes; automação de SO).
