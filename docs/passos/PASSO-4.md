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
1. [x] **Cabos**: modelo + física da corda + circuito, criar (ferramenta Conectar `C`, Ctrl+L
       com 2 nós), vários por nó, cortar com clique, cable ties (Alt + traço curto), popover de
       conexões, animação pontilhada nas mensagens, pular pelo cabo (Ctrl+Alt+→/←), encadear notas.
2. [x] **ORCH Bridge** (Rust): servidor, tokens, bridge.json, repasse para a interface, testes.
3. [x] **CLI `orch`**: `list`, `ask`, `reply`, `send`, `notes` (ler/escrever/criar), `notify`,
       `arrange`, `rename`/`color`, `help`; recuperação de conexão.
4. [x] **Skills** instaladas ao ligar; preferência para desligar.
5. [x] Testes, app nativo, docs e commits.

### Resultado do 4a (2026-11-27)
- **Cabos**: corda com física (padrão) ou circuito (menu do canvas → Estilo dos cabos). A física
  (`cables/physics.ts`) roda num laço `requestAnimationFrame` que escreve direto no SVG e para
  quando as cordas assentam. Criar: ferramenta Conectar (C, arrastar de um nó a outro), Ctrl+L
  (liga o 1º selecionado aos demais) ou "Conectar…" no menu do nó. Clicar no cabo corta (com
  "Desfazer"); a área de clique tem ~12 px na tela em qualquer zoom. Alt + traço por cima de 2+
  cordas cria um cable tie (arrastável; duplo clique desfaz). Selo com o nº de cabos no cabeçalho
  → popover (ir até a outra ponta, × desliga). Ctrl+Alt+→/← anda pelos cabos (← volta pelo
  caminho). Ctrl+Alt+N encadeia uma nota nova ligada, em espaço livre. Copiar/colar/duplicar
  levam os cabos internos; nota que entra num binder passa o cabo para o binder.
- **Ponte + CLI**: comandos `help`, `whoami`, `list`, `ask` (`--wait N`), `send`, `reply`,
  `notes` (list/read/write/append/new, `-` lê stdin), `notify`, `rename`, `color`, `arrange`.
  A lógica fica em `src/bridge/commands.ts` (o CLI só repassa). Mensagem vira colagem + Enter no
  terminal de destino; terminal "shell" puro é recusado (a mensagem viraria comando) salvo
  `--force`. Saída do CLI em inglês, como a skill (é lida por agentes).
- **Skill `orch`** (`src/bridge/skill.ts`): gravada ao ligar um terminal, só em ~/.claude e
  ~/.codex que já existem; opção no menu do canvas para desligar.
- Correções achadas no teste: popover saía da tela; clique no cabo errava com zoom baixo; com cable
  tie, o trecho curto sobrava corda e fazia laço (a partícula presa agora fica na proporção certa e
  a folga é menor em trechos curtos).
- Testes: 82 no front (+ cabos, física, tie, ponte) e 27 no Rust (+ HMAC/RFC 4231, token,
  servidor, skill, cópia do CLI).
- **Verificado no app nativo** (workspace temporário, apagado depois): a ponte subiu, os terminais
  receberam token/porta/PATH, a skill foi gravada (numa home de teste via `ORCH_AGENT_HOME`), e por
  HTTP — o mesmo protocolo do CLI — funcionaram whoami, list, notas (escrita aparece na nota),
  regra de alcance (B não vê a nota de A), `ask --wait` + `reply` (resposta "pong" voltou), entrega
  da mensagem no terminal B, `arrange`, token errado → 401 e pedido com `Origin` → 401.
  Cabos, popover, cortar, circuito, tie, encadear e pular verificados no modo web.
- **Não verificado: o executável `orch` rodando no terminal.** O Smart App Control do Windows desta
  máquina bloqueia qualquer .exe novo sem assinatura (inclusive o de `target/debug`). Não
  contornamos. Resolve com assinatura de código no empacotamento (passo 8), junto com incluir o
  `orch-cli` no instalador (`externalBin`). Em Linux/macOS e em Windows sem SAC não há bloqueio.

## 4b — próxima rodada
- **Lead**: checkbox, recrutar, reatribuir papel, dispensar, papéis, times mistos, auto-layout,
  contas, criar workspaces/rooms com permissão.
- **Squads**: criar, lista lateral, Lead fixado, regras, CLI.
- Conexão entre workspaces ("Nome @ Workspace"), `orch hub/workspace`, posicionamento inteligente
  de nós criados por agentes, diário de progresso automático.
