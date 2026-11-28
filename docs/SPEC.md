# SPEC — Funcionalidades do ORCH

Levantamento de referência feito em nov/2026 (ideias inspiradas no Maestri, recriadas do zero
com nomes e design próprios).

Cada linha começa com o **passo do `docs/ROADMAP.md`** em que ela fica pronta (visual + funcionando):

- **(1)…(8)** passo em que entra.
- **[X]** fora do escopo do ORCH 1.0.

Ao concluir um item, troque `(n)` por `✅`.

## 1. Canvas
- ✅ Canvas infinito 2D onde tudo fica
- ✅ Fundos: grade, liso ou transparente
- ✅ Inserir nó escolhendo a ferramenta e arrastando um retângulo (tamanho + posição)
- ✅ Tipos de nó: Terminal, Nota, Texto, Desenho, Arquivo/mídia, Grupo, Binder (Árvore de arquivos chega no passo 6 e Portal no 7)
- (1) Tamanhos padrão configuráveis; tamanhos encaixam em grade de 20px — *tamanhos padrão fixos por tipo; configurar fica para Settings (passo 8)*
- ✅ Mover pelo header; redimensionar por cantos e bordas
- ✅ Duplicar com Alt+arrastar ou menu → Duplicar
- (1) Deletar com Ctrl+W, menu ou lixeira na toolbar contextual — *Ctrl+W/Delete e menu prontos; toolbar contextual no passo 3*
- ✅ Focar nó na viewport
- ✅ Zoom para seleção e zoom para caber tudo
- (1) Zoom por scrub; modo de câmera instantânea opcional — *scrub e câmera instantânea: pendente*
- ✅ Blur: esconde conteúdo atrás de ícone de olho (header continua visível)
- ✅ Lift: duplo clique no header eleva o nó para painel centralizado; duplo clique devolve
- (6) Árvore de arquivos com editor abre como split largo quando elevada
- ✅ Dock: arrastar painel elevado até a borda vira coluna fixa
- ✅ Trocar de nó elevado (Ctrl+Tab; Alt+1–9)
- (1) Navegação: trackpad, botão do meio, Alt+scroll, espaço+arrastar, H = mão, botão direito, auto-scroll na borda — *trackpad, botão do meio, Alt/Ctrl+scroll, espaço, H e botão direito prontos; auto-scroll na borda pendente*
- (8) Modificador de zoom configurável, com detecção de conflito de gestos
- ✅ Pular para próximo/anterior nó conectado pelo cabo (Ctrl+Alt+→/←)
- ✅ Ciclar entre nós (Ctrl+Tab / Ctrl+Shift+Tab)
- ✅ Pular para terminal por número (segurar modificador mostra badges)
- ✅ Minimapa (Ctrl+Shift+M) e controles de zoom no canto inferior direito
- ✅ Grupos: Ctrl+G cria moldura nomeada com cor; Ctrl+Shift+G desagrupa; renomear; mover junto; membros travados; clique atravessa; grupo de 1 se dissolve; copiar/colar/duplicar/undo preservam grupo
- ✅ Alinhar e distribuir (8 ações)
- ✅ Tidy (Ctrl+Shift+T): organiza em grade e cicla layouts
- ✅ Snap magnético (Ctrl ao arrastar) nas bordas dos vizinhos
- ✅ Seleção tracejada; clique no vazio desseleciona; Shift+clique soma; caixa de seleção
- ✅ Reordenar elementos (frente/trás)
- (2) Material do nó: vidro translúcido ou opaco; estilos de seleção
- (8) Foco ao passar o mouse (opcional), "Reset Focus"
- (8) Feedback háptico (toggle) — depende de hardware
- (8) Suporte a toque no canvas
- ✅ Menu de botão direito → Add (presets de terminal, Nota, Arquivo, Árvore, Portal, Texto)
- ✅ Colar no local clicado / ao lado da última colagem, preservando conexões e grupos
- ✅ Clicar em qualquer lugar para criar nota ou abrir seletor de terminal
- ✅ Soltar pasta → árvore; soltar vídeo → player; soltar imagem no terminal → envia ao agente
- ✅ Posicionamento inteligente, em espaço livre, de nós criados por agentes
- ✅ Padrões de novo elemento (adotar tamanho/fonte/tema/cor de um existente)
- ✅ Undo/redo por workspace (Ctrl+Z / Ctrl+Shift+Z) — arquitetura de comandos preparada no passo 2
- ✅ Exportar canvas como imagem
- (1) Copiar e colar pelo menu Editar — *pendente (vai junto com o menu Editar)*

## 2. Desenho e formas
- ✅ Ferramentas de esboço: setas, fluxos, formas à mão livre
- ✅ Smart Draw: traço à mão livre vira forma geométrica
- ✅ Biblioteca de formas: retângulo, hexágono, estrela, nuvem, setas em bloco
- ✅ Raio de canto ajustável e preenchimento sólido
- ✅ Pincel com pressão (caneta)
- ✅ Espessura de traço ([ e ])
- ✅ Colocar com botão direito / colar na posição do cursor
- ✅ Blocos de texto multilinha (Shift+Enter)
- ✅ Atalhos de tecla única: H mão, B desenho (retângulo), V seleção, N nota, L texto, T terminal, F árvore, P portal, Espaço pan
- (6) Quick Look no Espaço (prévia rápida de arquivo, junto com a árvore de arquivos)

## 3. Workspaces
- ✅ Workspace = projeto com diretório, ícone, nome e layout salvo
- ✅ Rodam em segundo plano; vários ativos ao mesmo tempo
- ✅ Cada workspace lembra onde você parou
- ✅ Criar pelo + da sidebar; editar nome, ícone, diretório e instruções de agente
- ✅ Gerenciar CLAUDE.md e AGENTS.md na tela de edição, com sincronização opcional
- (5) Importar/exportar workspace como arquivo `.orch` (com prévia)
- ✅ Duplicar e deletar workspace (menu)
- (6) Preferência de IDE por workspace e "Abrir no editor"
- ✅ Ícones: picker de ícones, emoji e cor customizada
- (1) Sidebar: pastas, divisórias, seleção múltipla, reordenação — *reordenação pronta; pastas, divisórias e seleção múltipla pendentes*
- ✅ Mini sidebar (só ícones; hover mostra nome)
- ✅ Contagem de terminais carregados na sidebar (hibernados não contam)
- ✅ Unload / hibernação de workspace (abrir de novo acorda); ao abrir o app só o ativo carrega
- ✅ Trocar de workspace: Ctrl+↑/↓, Ctrl+[ / ], Ctrl+número
- ✅ Novo workspace (Ctrl+Shift+N)
- [X] Indexação no Spotlight (só macOS; talvez extra opcional)
- (8) Abrir em nova janela

## 4. Hubs (agrupadores de workspaces)
- ✅ Sidebar dividida em listas (trabalho, pessoal, cliente)
- ✅ Ícones na base da sidebar; clicar troca; arrastar reordena
- ✅ Ponto de atenção quando algum agente do Hub precisa de você
- ✅ Primeiro Hub não pode ser deletado
- ✅ Criar com nome, ícone e cor; editar; deletar move workspaces para o primeiro
- ✅ Mover workspace entre Hubs ("Mover para", "Novo Hub…")
- (8) Hub de outro computador (via ORCH Link), ícones apagados offline, reconexão
- (8) Copiar/colar elementos entre computadores (até 2 GB, toast de progresso)
- ✅ CLI: hub list/create, workspace move --hub

## 5. Terminais e agentes
- ✅ Criar terminal pela toolbar; modal com presets de agente
- ✅ Agentes: Claude Code, Codex, OpenCode, Gemini CLI, Copilot CLI, shell, CLIs customizados (só presets visuais)
- ✅ Nome, ícone, cor, tema e fonte por terminal (aba Aparência)
- ✅ Diretório de trabalho por terminal
- ✅ Presets de terminal e de agente (Quick Start)
- ✅ Renderização GPU (xterm WebGL, até 12 terminais; depois DOM), Powerline/CJK pela fonte escolhida, padding configurável
- ✅ Temas: Sistema, Escuro, Claro, Custom; 30+ esquemas
- ✅ Importar esquemas iTerm2 / Ghostty de uma pasta, sem reiniciar
- ✅ Seguir aparência do sistema com par de temas claro/escuro
- ✅ Buscar no terminal (Ctrl+F), limpar buffer (Ctrl+K)
- ✅ Copiar ao selecionar; Smart Copy (Ctrl+Shift+C)
- ✅ Aumentar/diminuir fonte (Ctrl+=/−/0); seletor de fonte (lista + qualquer fonte instalada)
- (2) Trava de auto-scroll (Ctrl+Shift+B)
- (2) Caminhos e links clicáveis (Ctrl+clique; Ctrl+Shift+clique abre em portal) — *Ctrl+clique abre no navegador; abrir em portal: passo 7*
- ✅ Arrastar arquivos e imagens para o terminal (com upload via SSH)
- ✅ Option como Meta, teclados internacionais, mouse para tmux/Vim (xterm), Ctrl+Backspace em shells POSIX
- (2) Seleção persiste em streaming; scroll correto em tela alternativa
- ✅ Sessões persistentes via tmux (`new-session -A` reconecta) — *Linux/macOS/WSL/SSH/Docker; Windows nativo não tem tmux*
- ✅ Impedir sono do computador; unload de terminais individuais
- ✅ Limite de memória por terminal
- ✅ Ponto de atenção quando o terminal para de produzir saída
- ✅ Ciclar terminais que precisam de atenção (Ctrl+Shift+A), lista (Ctrl+Alt+A)
- ✅ Notificações do sistema que focam o terminal ao clicar
- ✅ Papéis (roles): nome, badge colorido, instruções; exemplos Lead, Construtor, Revisor, Testador, Documentador…
- ✅ Papéis: instrução injetada no Claude Code (`--append-system-prompt`), CLAUDE.md/AGENTS.md sincronizados, `role.json` portátil — *papéis por workspace: passo 4*
- ✅ "Descobrir papéis": escanear `role.json` no diretório e importar
- ✅ Seletor de papéis; trocar papel pelo botão direito
- (7) Contas por CLI (layout): várias contas, chave no cofre do sistema, mostra só 4 últimos caracteres
- (7) Anéis de uso (layout): janela de 5h e semanal por provedor/conta, horário de reset
- (5) Prompts salvos (digitar $), globais ou por workspace (PROMPT.md / SKILL.md)
- ✅ Skills do app instaladas automaticamente para os agentes
- (6) Revisão de código agentic de diffs selecionados
- (5) Perguntas no chat com respostas selecionáveis

## 6. Chat sobre o terminal
- (5) Face chat e face shell; botão ou Ctrl+J alterna
- (5) Badge de não lidas; "iniciar em modo chat"; divisor ao trocar
- (5) 7 threads por terminal com cores fixas; trocar por bolinhas; travadas durante turno; limpar thread
- (5) Threads sobrevivem a reinício, compactação e troca de CLI
- (5) Agente relê últimos turnos / semana / intervalo
- (5) Linha "working" com saída ao vivo durante o turno
- (5) `/` envia o teclado ao shell
- (5) Esc interrompe o turno (visual)
- (5) Markdown, tabelas copiáveis, código com highlight e copiar, Mermaid, imagens
- (5) Card por arquivo gerado (abrir, prévia, mostrar na pasta, copiar caminho…); arrastar para o canvas
- (5) Selecionar → Citar; buscar na conversa; deletar mensagem; limpar histórico; fonte configurável

## 7. Prompt Composer
- (5) Caixa flutuante sobre qualquer terminal (Ctrl+Shift+P); segue o foco
- (5) `@` menciona terminais, notas, portais, arquivos, @Lead e ações (@Nova Nota, @Novo Portal, @Nova Room)
- (5) Agentes de outro workspace aparecem como "Nome @ Workspace"
- (5) `#` abre o seletor de arquivos
- (5) Colar screenshots, soltar arquivos, clipe; imagens como prévias inclinadas; arquivos como chips
- (5) Colagens grandes (>800 caracteres ou >2 linhas) viram pill ("Texto colado #2 · 42 linhas")
- (5) Rascunho por terminal que sobrevive a Esc e troca de workspace
- (5) Composer vazio deixa setas/Enter/Tab passarem ao terminal
- (5) Enter envia, Shift+Enter nova linha; tamanho do texto ajustável

## 8. Notas
- ✅ Nota = arquivo .md fixado no canvas
- ✅ Modo cru e formatado (tabelas, títulos, código, negrito, itálico)
- ✅ LaTeX nas notas
- ✅ Imagens coladas na nota
- ✅ Mermaid (flowchart, sequence, class, state, ER, pie, gitgraph…)
- ✅ Tabelas: copiar como HTML/RTF/TSV, Markdown, célula
- ✅ Travar conteúdo (agente lê mas não escreve)
- ✅ Nome automático pela primeira linha ou fixo
- ✅ Encadear notas (mapa mental): Ctrl+Alt+N cria nota ligada ao lado
- ✅ Mover arquivo para caminho próprio; usar .md/.txt externos
- ✅ Fontes customizadas
- ✅ Agentes registram progresso e decisões automaticamente — *nota "Diário" + `orch log`*

## 9. Binders
- ✅ Selecionar 2+ notas → "Colocar em Binder"
- ✅ Soltar nota dentro adiciona; arrastar aba para fora remove
- ✅ Clicar na aba vira a página; hover pré-visualiza; arrastar reordena
- ✅ Uma nota só pode estar em um binder (regra)
- ✅ Agente conectado acessa todas as páginas
- ✅ Travar página individual
- ✅ Cor aleatória ou uniforme para páginas
- ✅ Binder nomeado persiste vazio (colunas de kanban)

## 10. Conexões (cabos)
- ✅ Ligar dois terminais instala skill de conversa entre agentes
- ✅ Ligar terminal a nota, binder e squad (portal no passo 7)
- ✅ Criar pela ferramenta de conexão ou Ctrl+L; vários cabos por nó
- ✅ Conexão entre workspaces ("Nome @ Workspace")
- ✅ Agentes só alcançam pares conectados (regra)
- ✅ Estilos: corda com física (padrão) ou circuito (ortogonal, máx. duas curvas)
- ✅ Cordas desviam dos nós; clicar para cortar
- ✅ Cable ties (Alt + traço curto agrupa cordas)
- ✅ Popover de conexões: outra ponta, ir até ela, × remove
- ✅ Animação pontilhada quando há troca de mensagens

## 11. Lead (modo gerente)
- ✅ Checkbox "Lead" ao criar/editar terminal
- ✅ Recrutar: cria terminal conectado com agente e papel adequados
- ✅ Conectar recrutas às notas do Lead
- ✅ Reatribuir papel e editar prompt (reinicia mantendo posição e conexões)
- ✅ Dispensar recruta
- ✅ Criar, editar e remover papéis pelo Lead
- ✅ Criar workspaces (permissão do Lead ou do usuário) — *rooms no passo 6*
- ✅ Escolher agente por papel (times mistos)
- ✅ Auto-layout dos recrutas
- (7) Recrutar numa conta específica e trocar conta mantendo tudo — *depende das contas (passo 7)*
- ✅ Organizar o time em squads

## 12. Squads
- ✅ Selecionar 2+ terminais → Criar Squad; ocupa o lugar de um membro
- ✅ Adicionar arrastando, menu ou +
- ✅ Remover arrastando para o canvas
- ✅ Mover entre squads, reordenar, filtrar, pular por número
- ✅ Lista lateral: ponto de atenção / trabalhando; última mensagem e horário
- ✅ Lista redimensionável que dobra em coluna de avatares
- ✅ Lead fixado no topo como tile grande
- ✅ Membros conversam entre si; conectar a squad conecta todos
- ✅ Regras: um terminal por squad, squad de 1 se dissolve — *"mesma room" entra com as rooms (passo 6)*
- ✅ Editar nome e cor; dissolver; deletar — *ícone próprio: passo 8 (aparência)*
- ✅ CLI: squad create/add/remove/dissolve/rename/color

## 13. Blueprints
- (5) Salvar seleção como layout com nome, descrição, ícone, cor e prévia
- (5) Guarda nós, notas, URLs, desenhos, grupos, conexões, papéis e comandos de início
- (5) Remove scrollback, estado, SSH/Docker, caminhos absolutos; preenche no destino
- (5) Paleta flutuante (Ctrl+Shift+L): cards com prévia, busca, filtros, arrastar para o canvas
- (5) Editar, atualizar (comparação lado a lado), salvar como arquivo, deletar
- (5) Mesclagem de papéis em conflito
- (5) Compartilhar como arquivo; importar com tela de revisão
- (5) Aviso de segurança: importar executa comandos
- (5) Armazenado como JSON legível

## 14. Árvore de arquivos e editor
- (6) Vários nós de árvore por canvas, cada um com raiz e modo próprios
- (6) Modos: lista, grade com miniaturas, Diff, Grafo de commits, Editor (visual)
- (6) Criar, renomear, mover, deletar; ordenar; fixar; ordem reversa
- (6) Busca por nome (visual); `>` busca dentro dos arquivos
- (6) Busca fuzzy real
- (6) Arrastar arquivo para agente ou canvas
- (6) Badges de status git (mock)
- (6) Links simbólicos, varredura em segundo plano, árvores remotas
- (6) "Abrir com" lembrando o app por extensão
- (6) Editor embutido completo (highlight, buscar/substituir, multi-cursor, go-to-definition…) — provável CodeMirror 6
- (6) Selecionar texto → enviar a agente
- (6) Visualizadores de imagem, vídeo, áudio e PDF
- (6) Diff: citar bloco, follow mode

## 15. Git
- (6) Menu de branch: commit, pull, push, checkout, nova branch, merge, fetch, stash
- (6) Stage/unstage/discard por arquivo e por linha; conflitos
- (6) Diff com highlight; grafo de commits; detalhes; desfazer
- (6) Publicar branch, sincronizar, push com um clique
- (6) git-lfs; erros selecionáveis

## 16. Branch Rooms
- (6) Cada room é um canvas separado com checkout, branch e terminais próprios
- (6) Tipos: git worktree ou cópia independente
- (6) Copy-on-write (APFS, btrfs, XFS); no Windows vira checkout normal
- (6) Criar com nome, branch nova/existente, clonar layout, pasta existente, multi-repo
- (6) Visão geral de todas as rooms com navegação por setas
- (6) Status: trabalhando, bloqueada, pronta para revisão, concluída
- (6) Land: merge local ou Pull Request (gh / glab, sem guardar tokens)
- (6) Acompanhar PRs, pedir ao agente para atender review / corrigir checks
- (6) Merge (commit, squash, rebase); remover room após merge
- (6) Room a partir de um PR
- (6) Provedores: GitHub, GitLab, customizados via JSON
- (6) Hooks Setup / Run / Teardown
- (6) Renomear, deletar, abrir no IDE, copiar caminho, unload
- (6) CLI: room create/list/land/delete/status

## 17. Portais
- (7) Nó de navegador (barra de URL, viewport mock)
- (7) Instância isolada com armazenamento persistente; sessões compartilhadas
- (7) Screenshot, mutar, user-agent, inspetor, auto-retry, localhost, certificados
- (7) Mostrar e redimensionar viewport (presets)
- (7) Modo remoto ou local
- (7) Automação pelo agente (clicar, digitar, ler DOM, console…)
- (7) Design Mode (rabiscar área → perguntar ao agente)
- (7) Dispositivos: emulador Android, celular via USB, Simulador iOS (macOS)
- (7) Seletor de dispositivos; renderização do framebuffer; controles; agente opera o dispositivo

## 18. Computer Use
- (7) Agentes operam outros apps em segundo plano
- (7) Ativar em Settings; helper com permissões do sistema
- (7) Aprovação por agente e por app (Permitir, 1 hora, Negar)
- (7) Cursor nomeado por agente; fila por app
- (7) Item na bandeja com agentes ativos; Stop / Stop All; Revoke
- (7) Control mode com Esc 3× para encerrar
- [X] Bypass de permissões (perigoso; não entra)
- (7) CLI: computer apps/snapshot/click/fill…
- (7) Diferenças por SO (Windows, Linux Xorg/Wayland, macOS)

## 19. Routines
- (5) Prompt + intervalo + terminal alvo (layout da tela)
- (5) Encadear passos com &&
- (5) Pausar, retomar, editar, deletar; indicador ao vivo; histórico
- (5) Casos de uso: testes contínuos, monitoramento, loop de review…

## 20. Ambientes de execução
- ✅ Seletor de ambiente no modal de terminal (Local, WSL, SSH, Docker…)
- ✅ Local, tmux, WSL (distro), SSH (alias do ~/.ssh/config), Docker exec — *Docker Sandbox, teste/túnel SSH e runtime customizado: passo 7*
- (2) Ambiente padrão por workspace e override por terminal
- (2) Porta de ponte, token por terminal, variáveis injetadas — *variáveis ORCH_* injetadas; porta de ponte e token: passo 4*
- (2) Sessões persistentes com popover de processos
- (2) Provisionamento automático do CLI, skills e papéis no remoto
- ✅ Uploads em /tmp/…-drops/

## 21. Command Bar
- (5) Ctrl+P; busca fuzzy que ignora caixa e acentos
- (5) Indexa terminais, notas, textos, arquivos, portais e workspaces (mock)
- (5) Ações globais: criar terminal/nota/portal/workspace/room, zoom, trocar workspace…
- (5) Ações contextuais por tipo de nó
- (5) Ask…: mandar mensagem a um terminal com prévia da resposta (mock)
- (5) Check…: visão só-leitura da saída de um terminal (mock)
- (5) Listar todos os elementos do workspace (Ctrl+Alt+E) ou de todos

## 22. Digest (opcional)
- (7) Janela flutuante que observa os agentes (Ctrl+Shift+O)
- (7) Notifica quando um agente termina, com resumo e próximos passos
- (7) Responde "o que o agente X está fazendo?" lendo o terminal
- (7) Adiciona itens a uma nota própria; resume notas conectadas
- (7) LLM local (Ollama / llama.cpp), sem nuvem

## 23. Remoto (ORCH Link, Mobile, Server)
- (8) Protocolo documentado (HTTPS/WSS, TLS com pinning, pareamento QR/código, tokens, papéis owner/guest)
- [X] ORCH Mobile (pós-1.0, projeto separado): visão dos agentes, aprovar/rejeitar, terminal em stream, chat, push
- (8) ORCH Server headless em Linux (pair, status, doctor, devices…)
- (8) Agentes, cabos e asks entre computadores

## 24. CLI do app (usado pelos agentes)
- (4) notes, arrange, squad, blueprint, presets, room, workspace, hub, portal, routine, notify, ask, list, recruit, computer, debug — ✅ no 4a: notes, arrange, notify, ask/send/reply, list, whoami; ✅ no 4b: squad, workspace, hub, recruit, dismiss, role, roles, log; blueprint/presets (5), room (6), portal/computer (7), routine (5), debug (8)
- ✅ Renomear e mudar cor de agentes, squads e notas pelo CLI
- ✅ Servidor entre agentes que se recupera sozinho (inclusive após sono)

## 25. Organização, backup e configurações
- (8) Backup e restauração com snapshots de hora em hora
- (8) Aparência clara, escura ou do sistema; tamanhos padrão; padrões de novo item
- (8) Todos os atalhos remapeáveis (Settings → Atalhos) — registro central desde o passo 2
- (8) Abas de Settings: Geral, Canvas, Terminal, Notas, Editor, Agentes (Papéis, Contas, Uso, Skills, Controle), Notificações, Atalhos, Link, Toolbar, Dados
- (8) Lista de notificações; contadores de atenção; confirmação ao fechar
- (8) "Reportar problema" com diagnóstico local
- ✅ Localização: pt-BR e en desde o início (mais idiomas depois)
- ✅ Privacidade: zero telemetria, JSON + Markdown local, sem conta (princípio de arquitetura)

## 26. Fora do escopo
- [X] Licença, trial, Pro e Teams — ORCH é gratuito
- [X] Integração exclusiva com Apple Foundation Models — trocada por LLM local opcional (Digest)
- [X] Spotlight e Liquid Glass — específicos do macOS; podem virar extras opcionais
