# Passo 6 — Código: árvore de arquivos, editor, Git e Branch Rooms

## Plano
1. Rust: `fs_list`, `fs_op` (mkdir/touch/rename/copy/remove), `fs_search` (nome ou conteúdo, pula
   `.git`, `node_modules`, `target`…) e `proc_run_stdin` (para `git apply -`).
2. Git = o `git` instalado do usuário, chamado pelo Rust (`proc_run`). Parsers puros em
   `src/code/git.ts` (status porcelain, diff, patch de uma linha), testados em `code.test.ts`.
3. O nó "Árvore de arquivos" ganha corpo próprio (`code/FileTreeBody.tsx`) e as Rooms viram
   workspaces normais com o campo `room`.

## O que entrou
- **Árvore** (`FileTreeBody.tsx`), com modos **lista**, **grade**, **diff**, **grafo** e **editor**.
  - Criar, renomear, duplicar e apagar arquivos.
  - Buscar por nome; com `>` na frente, busca no conteúdo.
  - Selos de status do git (M/A/D/U), também nas pastas.
  - "Abrir com…", lembrado por extensão em `state.json`.
  - Arrastar um arquivo até um terminal cola o caminho; soltar no canvas cria um nó Arquivo.
  - Atualiza quando a janela volta ao foco.
- **Editor** (CodeMirror 6, `Editor.tsx`):
  - Abas, Ctrl+S salva, aviso de não salvo.
  - Busca (Ctrl+F), highlight para JS/TS, Python, Rust, JSON, CSS, HTML e Markdown.
  - Mídia abre no visualizador do nó Arquivo.
  - Botão "mandar seleção a um agente".
- **Git**:
  - Menu do branch (`gitMenu.ts`): commit, pull, push/publicar, fetch, novo branch, merge, stash, LFS pull e trocar de branch.
  - Modo diff: preparar, tirar ou descartar por arquivo, **stage por linha** (clique na linha) e caixa de commit.
  - "Revisar com agente" manda o diff para um terminal (revisão de código agentic).
- **Branch Rooms** (`rooms.ts`, `RoomsDialog.tsx`, Ctrl+Alt+R):
  - Criar por worktree ou cópia (`git clone --local`), ou a partir de um PR/MR.
  - Pastas em `~/.orch/rooms/`.
  - O canvas do pai é copiado com os caminhos trocados.
  - Status (trabalhando/travada/em revisão/pronta), navegação por setas.
  - **Land** por merge, squash, rebase ou PR/MR (`gh`/`glab`), com acompanhamento do PR.
  - Hooks setup/teardown, abrir no IDE (`ide` do workspace, padrão `code`), descarregar e apagar.
  - CLI: `orch room list|create|status|land|delete`.

## Decisões
- **Por que o `git` do usuário e não uma lib?** Usa a configuração, as credenciais e os hooks que
  a pessoa já tem, e o comportamento é exatamente o do terminal. O custo é exigir git instalado.
- **Stage por linha:** monta um patch de uma linha só (as outras remoções viram contexto, as outras
  adições somem) e aplica com `git apply --cached`.
- **Land exige tudo commitado** na room e o original limpo: assim nunca se perde trabalho.

## Pendências (para depois)
- Watcher de arquivos em segundo plano (hoje: atualiza ao focar a janela e no botão).
- Árvores remotas (SSH), follow mode, resolver conflitos visualmente, copy-on-write.
