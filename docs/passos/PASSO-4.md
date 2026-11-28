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

## 4b — esta rodada
Decisões:
- **Squad = nó novo (`kind: "squad"`)**, no mesmo molde do binder: os terminais membros continuam
  em `nodes`, mas saem de `order` (o canvas não os desenha soltos). O corpo da squad mostra a lista
  de membros à esquerda e o terminal ativo à direita. Os processos continuam vivos fora do React,
  então trocar de membro não reinicia nada.
- **Regras da squad** (`canvas/squads.ts`, puro e testado): só terminais; um terminal por squad;
  squad com 1 membro se dissolve (o membro volta ao canvas no lugar dela). Cabo num membro passa
  para a squad. Ligar a squad a algo liga todos os membros, e membros da mesma squad se alcançam.
- **Lead** = `term.lead`. Só o Lead pode `recruit`, `dismiss`, `role`, `roles`, `squad` e criar
  workspaces. Um agente que não é Lead pode pedir para criar um workspace, mas aí o usuário confirma.
  Recruta guarda `term.recruitedBy`, e o Lead só dispensa os próprios recrutas.
- **Recrutar**: cria um terminal com papel e agente, ligado ao Lead e às notas do Lead, numa grade ao
  lado dele (auto-layout). Agente por papel: `--agent`, senão o preferido do papel, senão o do Lead
  (times mistos). A tarefa inicial (`--task`) vira o prompt inicial do CLI quando ele aceita
  (Claude Code, Codex, Gemini).
- **Conexão entre workspaces**: os cabos ficam no canvas, então uma ligação entre workspaces fica
  em `state.json` (`links`). Ela aparece como "Nome @ Workspace" no popover e no `orch list` e
  segue a mesma regra de alcance.
- **Diário**: `orch log <texto>` anexa uma linha com hora e autor à nota "Diário" do workspace
  (criada e ligada na primeira vez). Recrutar, dispensar e trocar papel entram sozinhos no diário
  do Lead. A skill pede que os agentes registrem progresso e decisões.
- **Fica para depois**: contas (passo 7, junto com o cofre) e rooms (passo 6). O CLI responde que
  ainda não existem.

Tarefas:
1. [x] Modelo (squad, lead, links, agente por papel) + regras puras + testes.
2. [x] Squad na interface: criar, lista lateral, Lead fixado, adicionar/remover arrastando, filtro,
       números, renomear/cor/dissolver.
3. [x] Lead: checkbox, recrutar, dispensar, papel, papéis, auto-layout, workspaces.
4. [x] CLI: `squad`, `recruit`, `dismiss`, `role`, `roles`, `workspace`, `hub`, `log`; alcance
       entre workspaces; posicionamento inteligente.
5. [x] Testes, app, docs e commits.

### Resultado do 4b (2026-11-28)
- **Squads** (`canvas/squads.ts`, `SquadBody.tsx`, `squadActions.ts`):
  - criar com 2+ terminais (Ctrl+Shift+S, barra de seleção ou menu do nó);
  - adicionar soltando um terminal em cima da squad, pelo "+" ou pelo menu;
  - tirar arrastando o membro para fora; mover para outra squad pelo menu do membro;
  - reordenar arrastando; filtrar (com 5+ membros); 1–9 e setas com a lista em foco;
  - a lista mostra estado (atenção / trabalhando), última mensagem e horário; a borda redimensiona
    e, estreita, vira coluna de avatares; o Lead fica no topo como tile grande;
  - dissolver (menu) devolve todos com os cabos; apagar a squad apaga os membros.
- **Lead** (`term.lead`):
  - checkbox no Quick Start e nas configurações do terminal (escolher o papel Lead já marca);
  - "Instruções extras" por terminal, somadas às do papel; o Lead recebe ainda um anexo
    explicando os comandos do time (`roles.ts` → `roleText`);
  - agente preferido por papel no diálogo de papéis (times mistos).
- **CLI novo**: `recruit`, `dismiss`, `role`, `roles` (list/new/edit/remove), `squad`
  (list/create/add/remove/dissolve/rename/color), `workspace` (list/new/move), `hub` (list/new),
  `log`. `room` e `account` respondem que chegam nos passos 6 e 7.
  - Recruta: ligado ao Lead e às notas/binders dele, posto numa grade de 2 colunas ao lado do
    Lead (ou no espaço livre mais perto). A tarefa vira o prompt inicial em Claude Code, Codex e
    Gemini (só no primeiro início).
  - Papéis prontos são achados pelo id em inglês (`tester`, `reviewer`…), porque os nomes são
    traduzidos.
  - Workspace pedido por quem não é Lead abre uma confirmação para o usuário. Criar workspace ou
    hub pelo CLI não troca a tela do usuário.
- **Entre workspaces** (`cables/links.tsx`): "Conectar a outro workspace…" no menu do nó. A
  ligação aparece no selo e no popover ("Nome @ Workspace", ir até lá, ×) e no `orch list`; dá
  para mandar mensagem, ler notas e renomear do outro lado. Apagar o nó remove a ligação.
- **Posicionamento** (`placement.ts`): nó criado por agente vai para o lugar livre mais perto
  (direita, embaixo, esquerda, em cima).
- **Diário** (`bridge/diary.ts`): `orch log`, mais as entradas automáticas de recrutar, dispensar
  e trocar papel. A skill pede que os agentes registrem progresso e decisões.
- Testes: 92 no front (+ squads, alcance via squad, posicionamento, papel/agente por nome,
  diário, ligações, tarefa inicial).
- **Verificado no modo web** (workspaces temporários, apagados depois):
  - recrutar com papel, agente, nome e tarefa; trocar papel;
  - squad: criar pelo CLI, regra "só o Lead", alcance de quem está ligado à squad;
  - squad na tela: trocar membro, arrastar para fora e de volta, avatares, tecla 2;
  - ligação entre workspaces pelo diálogo; `list`, `rename` e `log` dos dois lados;
  - confirmação ao recusar um workspace pedido por não-Lead;
  - `dismiss` recusando quem não é recruta;
  - Lead criando workspace sem trocar a tela;
  - limpeza da ligação ao apagar o nó; opção Lead no Quick Start.
- **Não verificado no app nativo**: um recruta abrindo de verdade um Claude Code/Codex com a
  tarefa como prompt inicial. Isso gastaria a conta do usuário; a montagem do comando está
  coberta por teste (`withTask`).
