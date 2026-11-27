# Passo 2 — Terminais reais e agentes

Objetivo: o nó de terminal vira um terminal de verdade (PTY + xterm.js) rodando o shell ou o CLI de
agente que o usuário já tem (Claude Code, Codex, OpenCode, Gemini, Copilot), local ou em WSL/SSH/Docker,
com ponto de atenção e papéis. São 43 itens na SPEC, então o passo foi dividido (como o ROADMAP prevê).

## Decisões
- **portable-pty** (do WezTerm, MIT): uma API para ConPTY no Windows e forkpty no Linux/macOS.
  Fica no crate `orch-core` (testável sem Tauri). Cada PTY tem uma thread que lê a saída em blocos
  de até 64 KB e manda para a tela por um **Channel do Tauri em bytes crus** (sem JSON: barato).
- **xterm.js + addon WebGL** (MIT): renderização pela GPU; cai para canvas/DOM se o WebGL falhar.
- **Sessões fora do React**: cada terminal vive num registro (`terminals/sessions.ts`). O nó só
  "empresta" o elemento do xterm. Trocar de workspace não mata nada: os agentes seguem rodando em
  segundo plano.
- **Agente = shell + comando**: abrimos o shell do usuário (PowerShell / $SHELL) e digitamos o CLI
  nele. Assim PATH, perfil e aliases funcionam, e quando o agente sai você fica no shell.
- **Ambientes como "embrulho" do processo**: WSL = `wsl.exe -d <distro> --cd <dir>`,
  SSH = `ssh -t <host>`, Docker = `docker exec -it <container> sh`. O agente é digitado dentro.
- **Atenção**: um terminal que produziu saída depois do seu último Enter e ficou quieto por 2,5 s
  ganha um ponto amarelo (no nó e no workspace da sidebar).
- **Zoom vs. seleção de texto**: com o canvas em zoom ≠ 100%, a seleção do xterm erra a posição
  (limitação de escala por CSS). O **Lift** (duplo clique no header) abre o terminal num painel
  centralizado em 100% — é o jeito certo de trabalhar dentro dele.

## 2a — esta rodada
1. [x] Rust: `orch-core::pty` (spawn, write, resize, kill, exit) + comandos Tauri + `agents_detect`.
2. [x] Sessões xterm (WebGL, fit, busca, links) e o nó de terminal no canvas.
3. [x] Quick Start dentro do nó novo (no lugar de um modal): presets com detecção do CLI, diretório, ambiente, papel.
4. [x] Papéis: Lead, Construtor, Revisor, Testador, Documentador + custom; badge no header;
       instruções gravadas em `~/.orch/roles/<id>.md` e expostas via `ORCH_ROLE` / `ORCH_ROLE_FILE`.
5. [x] Atenção (ponto + Ctrl+Shift+A cicla), Ctrl+F busca, Ctrl+K limpa, Ctrl+=/- fonte,
       copiar ao selecionar, Lift.
6. [x] Testes (Rust: PTY de verdade; Vitest: atenção/comandos), rodar no app nativo, docs, commits.

## 2b — esta rodada
1. [x] **Temas**: 30+ esquemas (paletas públicas, licenças MIT/similares, créditos em
       `docs/CREDITOS-TEMAS.md`), "Sistema" segue o tema do app com um par claro/escuro, import de
       `.itermcolors` (iTerm2) e de arquivos do Ghostty de uma pasta, sem reiniciar.
       **Aparência por terminal** (diálogo "Configurar terminal"): nome, cor, tema, fonte, tamanho,
       padding, scrollback (limite de memória), Ctrl+Backspace apaga palavra.
2. [x] **Sessões persistentes (tmux)**: opção por terminal; reabrir o app reconecta na mesma sessão
       (`tmux new-session -A`), inclusive em WSL/SSH/Docker. **Hibernar** workspace/terminal.
3. [x] **Blur** (olho no header), **Dock** (painel elevado vira coluna fixa à direita/esquerda),
       **badges de número** (segurar Alt mostra 1–9; Alt+N pula), Ctrl+Tab troca o terminal elevado.
4. [x] **Notificações do sistema** quando um terminal pede atenção com a janela sem foco;
       **impedir sono** (Windows: SetThreadExecutionState; macOS: caffeinate; Linux: systemd-inhibit);
       **arrastar arquivos** para o terminal (cola o caminho; via SSH envia por `scp` para `/tmp/orch-drops/`).
5. [x] **Instruções do projeto**: CLAUDE.md e AGENTS.md sincronizados com as instruções do workspace
       (bloco gerenciado `<!-- ORCH -->`, o resto do arquivo é seu). **Papéis**: instrução injetada no
       Claude Code (`--append-system-prompt`), `role.json` portátil (exportar) e "Descobrir papéis".
6. [x] Testes, app nativo, docs e commits.

## Resultado do 2a (2026-11-27)

Testado no app nativo (Windows, via WebView2 com depuração remota e screenshots):
- PowerShell real dentro do nó, cores da identidade, `Write-Output` + `Get-Location` ecoando.
- Detecção de CLIs na máquina: Claude Code, OpenCode e Copilot achados; Codex e Gemini não.
- Preset custom com papel Revisor: comando digitado sozinho, `$env:ORCH_ROLE` = Revisor,
  ponto de atenção amarelo no nó, no workspace e no Hub.
- Lift: o mesmo processo passa do nó para o painel e volta sem reiniciar.

Coisas que aprendemos no caminho (ficam como comentário no código):
- O ConPTY pede a posição do cursor (`ESC[6n`) ao abrir e espera resposta; o xterm responde.
- No Windows, `kill` do portable-pty devolve "os error 0" mesmo funcionando; ignoramos.
- Recarregar a interface deixava processos órfãos e dava "já existe um terminal": agora reabrir
  o mesmo id substitui o processo (com "geração"), e a interface chama `pty_reset` ao carregar.

Testes: Rust 11 (3 com PTY de verdade), Vitest 30.

## Resultado do 2b (2026-11-27)

Testado no app nativo (Windows, WebView2 com depuração remota e screenshots):
- Temas por terminal (Dracula, Gruvbox Light…) e o fundo do nó acompanhando o tema; "Sistema"
  troca junto com o tema do app usando o par claro/escuro.
- Diálogo **Configurar terminal**: mudar só aparência aplica na hora; mudar comando vira
  "Aplicar e reiniciar" (o comando novo rodou no PowerShell).
- **Blur** no header, **Dock** (esquerda/direita, redimensionável, arrastar o Lift até a borda),
  **Alt** mostra 1–9 nos terminais e **Alt+N** pula; **Ctrl+Tab** troca o terminal elevado.
- **Hibernar** workspace: todos os terminais viram "descarregado" com botão Acordar; abrir o
  workspace de novo acorda. Contagem de terminais carregados na sidebar.
- **Manter acordado** (Windows: SetThreadExecutionState) liga e desliga; **soltar arquivos** cola o
  caminho com as aspas certas do shell (PowerShell, POSIX, WSL `/mnt/c/...`; SSH/Docker enviam antes
  para `/tmp/orch-drops/`).
- **CLAUDE.md / AGENTS.md**: bloco `<!-- ORCH:BEGIN … -->` criado sem tocar no resto do arquivo;
  `role.json` exportado em `.orch/roles/` e achado pelo "Descobrir no projeto".

Decisões do 2b:
- **tmux não existe no Windows nativo**: a opção fica desligada para terminais Local no Windows e o
  terminal mostra um aviso. Em WSL/SSH/Docker (e Linux/macOS) usa `tmux new-session -A`, que cria ou
  reconecta. Apagar o nó encerra a sessão tmux; hibernar não.
- **Papel no Claude Code**: `--append-system-prompt` com o conteúdo do arquivo do papel (PowerShell:
  `Get-Content -Raw`; POSIX: `$(cat …)`). Outros CLIs recebem `ORCH_ROLE` / `ORCH_ROLE_FILE`.
- **Reordenar a sidebar com pointer events**: no Windows, ligar o "soltar arquivos" nativo desliga o
  drag-and-drop HTML5 da página, então trocamos a implementação.

Testes: Rust 17, Vitest 41.
