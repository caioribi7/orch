# Passo 4 — Conexões e orquestração

Objetivo: os nós passam a se ligar por **cabos** e os agentes ligados passam a conversar entre si, e
com as notas, por um **CLI `orch`** que fala com o app por uma ponte local. Como são ~45 itens na
SPEC, o passo foi dividido em duas rodadas.

## Decisões
- **Cabo = aresta no documento do canvas.** `CanvasDoc.edges` fica junto dos nós: entra no
  desfazer, em copiar/colar e no canvas.json. Apagar um nó apaga os cabos dele.
- **Física da corda fora do React.** É uma simulação Verlet: cada cabo tem ~14 partículas, as pontas
  ficam presas na borda dos nós e há gravidade leve. Também há restrição de comprimento, e as
  partículas são empurradas para fora dos nós (é assim que a corda desvia). O laço de animação
  (`requestAnimationFrame`) só roda enquanto alguma corda ainda está balançando; quando tudo
  assenta, ele para e o custo vai a zero. O SVG das cordas é atualizado direto no DOM, sem
  re-render do React.
- **Estilo circuito**: caminho ortogonal com no máximo duas curvas (sai pela borda certa, um
  cotovelo no meio).
- **ORCH Bridge** (Rust, em `orch-core`): servidor HTTP mínimo só em `127.0.0.1`, numa porta
  aleatória.
  - A porta fica em `~/.orch/bridge.json`.
  - Cada terminal recebe no ambiente `ORCH_BRIDGE` (url), `ORCH_NODE` (id) e `ORCH_TOKEN`
    (HMAC-SHA256 do id com um segredo guardado em `~/.orch/bridge.key`).
  - O token é estável, então uma sessão tmux que sobrevive ao app continua válida.
  - O Rust confere o token e repassa o pedido à interface, que conhece o canvas. Ela responde por
    `bridge_respond`.
- **Auto-recuperação**: se a conexão falha (app reiniciou, o PC dormiu e a porta mudou), o CLI relê
  `bridge.json` e tenta de novo. Se o listener morrer, o servidor reabre em outra porta e regrava o
  arquivo.
- **CLI `orch`** = binário Rust pequeno, só com a biblioteca padrão (cliente HTTP à mão).
  - Ele é compilado junto com o app (`src-tauri/src/bin/orch-cli.rs`).
  - Ao iniciar, o app copia o binário para `~/.orch/bin/orch[.exe]` e põe essa pasta no começo do
    `PATH` dos terminais.
  - Assim funciona em PowerShell, cmd, bash e no Git Bash que o Claude Code usa no Windows.
- **Regra de alcance**: o pedido chega com o id de quem pediu. A interface só deixa ler, escrever ou
  falar com nós **ligados por cabo** a ele. Um binder ligado dá acesso a todas as páginas.
- **Mensagem entre agentes**: o texto é escrito no terminal de destino como colagem (bracketed
  paste) + Enter, com um cabeçalho curto dizendo quem mandou e como responder. `orch ask` devolve na
  hora. `--wait N` espera até N s pela resposta (`orch reply`).
- **Skills**: ao ligar um terminal a outro nó, o app grava a skill `orch` (texto próprio do ORCH)
  em `~/.claude/skills/orch/` e `~/.codex/skills/orch/` se essas pastas existirem. Dá para
  desligar nas preferências.

## 4a — esta rodada
1. [ ] **Cabos**: modelo + física da corda + circuito, criar (ferramenta Conectar `C`, Ctrl+L
       com 2 nós), vários por nó, cortar com clique, cable ties (Alt + traço curto), popover de
       conexões, animação pontilhada nas mensagens, pular pelo cabo (Ctrl+Alt+→/←), encadear notas.
2. [x] **ORCH Bridge** (Rust): servidor, tokens, bridge.json, repasse para a interface, testes.
3. [ ] **CLI `orch`**: `list`, `ask`, `reply`, `send`, `notes` (ler/escrever/criar), `notify`,
       `arrange`, `rename`/`color`, `help`; recuperação de conexão.
4. [ ] **Skills** instaladas ao ligar; preferência para desligar.
5. [ ] Testes, app nativo, docs e commits.

### Andamento (2026-11-27)
- Feito: ponte Rust (`orch-core/bridge.rs`, testada), CLI `crates/orch-cli` (só mensageiro: a
  lógica dos comandos vai ficar no front), instalação do CLI em `~/.orch/bin` e da skill
  (`skills.rs`), comandos `bridge_env`/`bridge_respond`/`bridge_status`/`skills_install`, e o
  modelo `CanvasDoc.edges`/`ties` (as funções que remontam o doc já preservam os cabos).
- Falta: `normalizeEdges` (soltar cabos órfãos, redirecionar página de binder), camada de cabos
  (física/circuito, criar, cortar, ties, popover, pulso, pular), tratador de comandos do CLI no
  front (`src/bridge/`), env da ponte no spawn do terminal, texto da skill, testes e app nativo.

## 4b — próxima rodada
- **Lead**: checkbox, recrutar, reatribuir papel, dispensar, papéis, times mistos, auto-layout,
  contas, criar workspaces/rooms com permissão.
- **Squads**: criar, lista lateral, Lead fixado, regras, CLI.
- Conexão entre workspaces ("Nome @ Workspace"), `orch hub/workspace`, posicionamento inteligente
  de nós criados por agentes, diário de progresso automático.
