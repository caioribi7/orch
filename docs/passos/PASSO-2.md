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

## 2b — próxima rodada
Temas (30+, import iTerm2/Ghostty, par claro/escuro), Blur, Dock, sessões persistentes via tmux,
notificações do sistema, hibernação de workspace/terminal, limite de memória, impedir sono,
arrastar arquivos para o terminal, CLAUDE.md/AGENTS.md sincronizados, "Descobrir papéis",
injeção de instruções por agente, provisionamento remoto, badges de número ao segurar o modificador.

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
