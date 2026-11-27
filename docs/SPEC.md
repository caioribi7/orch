# SPEC — Funcionalidades do ORCH

Levantamento de referência feito em nov/2026 (ideias inspiradas no Maestri, recriadas do zero
com nomes e design próprios). Cada linha tem uma marcação de fase:

- **[V]** visual na fase 1: a interface existe e funciona com dados mockados. A lógica real vem depois.
- **[F]** funcional depois: não aparece na fase 1 (ou aparece só como item desabilitado).
- **[X]** fora do escopo do ORCH.

O número entre parênteses indica o passo do `docs/ROADMAP.md` em que o item visual é feito.

## 1. Canvas
- [V] (3) Canvas infinito 2D onde tudo fica
- [V] (3) Fundos: grade, liso ou transparente
- [V] (3) Inserir nó escolhendo a ferramenta e arrastando um retângulo (tamanho + posição)
- [V] (4-5) Tipos de nó: Terminal, Nota, Texto, Desenho, Árvore de arquivos, Portal, Arquivo/mídia, Grupo
- [V] (3) Tamanhos padrão configuráveis; tamanhos encaixam em grade de 20px
- [V] (4) Mover pelo header; redimensionar por cantos e bordas
- [V] (4) Duplicar com Alt+arrastar ou menu → Duplicar
- [V] (4) Deletar com Ctrl+W, menu ou lixeira na toolbar contextual
- [V] (3) Focar nó na viewport
- [V] (3) Zoom para seleção e zoom para caber tudo
- [V] (3) Zoom por scrub; modo de câmera instantânea opcional
- [V] (4) Blur: esconde conteúdo atrás de ícone de olho (header continua visível)
- [V] (4) Lift: duplo clique no header eleva o nó para painel centralizado; duplo clique devolve
- [V] (5) Árvore de arquivos com editor abre como split largo quando elevada
- [V] (4) Dock: arrastar painel elevado até a borda vira coluna fixa
- [V] (4) Trocar de nó elevado (Ctrl+Tab, Ctrl+1–9)
- [V] (3) Navegação: trackpad, botão do meio, Alt+scroll, espaço+arrastar, H = mão, botão direito, auto-scroll na borda
- [V] (8) Modificador de zoom configurável, com detecção de conflito de gestos
- [V] (5) Pular para próximo/anterior nó conectado pelo cabo (Ctrl+Alt+→/←)
- [V] (3) Ciclar entre nós (Ctrl+Tab / Ctrl+Shift+Tab)
- [V] (4) Pular para terminal por número (segurar modificador mostra badges)
- [V] (3) Minimapa (Ctrl+Shift+M) e controles de zoom no canto inferior direito
- [V] (5) Grupos: Ctrl+G cria moldura nomeada com cor; Ctrl+Shift+G desagrupa; renomear; mover junto; membros travados; clique atravessa; grupo de 1 se dissolve; copiar/colar/duplicar/undo preservam grupo
- [V] (5) Alinhar e distribuir (8 ações)
- [V] (5) Tidy (Ctrl+Shift+T): organiza em grade e cicla layouts
- [V] (3) Snap magnético (Ctrl ao arrastar) nas bordas dos vizinhos
- [V] (3) Seleção tracejada; clique no vazio desseleciona; Shift+clique soma; caixa de seleção
- [V] (5) Reordenar elementos (frente/trás)
- [V] (4) Material do nó: vidro translúcido ou opaco; estilos de seleção
- [V] (8) Foco ao passar o mouse (opcional), "Reset Focus"
- [F] Feedback háptico (toggle) — depende de hardware
- [F] Suporte a toque no canvas
- [V] (3) Menu de botão direito → Add (presets de terminal, Nota, Arquivo, Árvore, Portal, Texto)
- [F] Colar no local clicado / ao lado da última colagem, preservando conexões e grupos
- [V] (3) Clicar em qualquer lugar para criar nota ou abrir seletor de terminal
- [F] Soltar pasta → árvore; soltar vídeo → player; soltar imagem no terminal → envia ao agente
- [F] Posicionamento inteligente, em espaço livre, de nós criados por agentes
- [F] Padrões de novo elemento (adotar tamanho/fonte/tema/cor de um existente)
- [F] Undo/redo por workspace (Ctrl+Z / Ctrl+Shift+Z) — arquitetura de comandos preparada no passo 2
- [F] Exportar canvas como imagem
- [F] Copiar e colar pelo menu Editar

## 2. Desenho e formas
- [V] (5) Ferramentas de esboço: setas, fluxos, formas à mão livre
- [F] Smart Draw: traço à mão livre vira forma geométrica
- [V] (5) Biblioteca de formas: retângulo, hexágono, estrela, nuvem, setas em bloco
- [V] (5) Raio de canto ajustável e preenchimento sólido
- [F] Pincel com pressão (caneta)
- [V] (5) Espessura de traço ([ e ])
- [F] Colocar com botão direito / colar na posição do cursor
- [V] (5) Blocos de texto multilinha (Shift+Enter)
- [V] (5) Atalhos de tecla única: H mão, B retângulo, V seleção, N nota, L texto, T terminal, F árvore, P portal, Espaço pan/Quick Look

## 3. Workspaces
- [V] (3) Workspace = projeto com diretório, ícone, nome e layout salvo
- [F] Rodam em segundo plano; vários ativos ao mesmo tempo
- [F] Cada workspace lembra onde você parou
- [V] (3) Criar pelo + da sidebar; editar nome, ícone, diretório e instruções de agente
- [V] (8) Gerenciar CLAUDE.md e AGENTS.md na tela de edição, com sincronização opcional
- [F] Importar/exportar workspace como arquivo `.orch` (com prévia)
- [V] (3) Duplicar e deletar workspace (menu)
- [V] (8) Preferência de IDE por workspace e "Abrir no editor"
- [V] (3) Ícones: picker de ícones, emoji e cor customizada
- [V] (3) Sidebar: pastas, divisórias, seleção múltipla, reordenação
- [V] (3) Mini sidebar (só ícones; hover mostra nome)
- [V] (3) Ícones de terminal na sidebar: apagados = hibernados, opacos = carregados
- [F] Unload / hibernação de workspace; ao abrir o app só o ativo carrega
- [V] (3) Trocar de workspace: Ctrl+↑/↓, Ctrl+[ / ], Ctrl+número
- [V] (3) Novo workspace (Ctrl+Shift+N)
- [X] Indexação no Spotlight (só macOS; talvez extra opcional)
- [F] Abrir em nova janela

## 4. Hubs (agrupadores de workspaces)
- [V] (3) Sidebar dividida em listas (trabalho, pessoal, cliente)
- [V] (3) Ícones na base da sidebar; clicar troca; arrastar reordena
- [V] (3) Ponto de atenção quando algum agente do Hub precisa de você
- [V] (3) Primeiro Hub não pode ser deletado
- [V] (3) Criar com nome, ícone e cor; editar; deletar move workspaces para o primeiro
- [V] (3) Mover workspace entre Hubs ("Mover para", "Novo Hub…")
- [F] Hub de outro computador (via ORCH Link), ícones apagados offline, reconexão
- [F] Copiar/colar elementos entre computadores (até 2 GB, toast de progresso)
- [F] CLI: hub list/create, workspace move --hub

## 5. Terminais e agentes
- [V] (4) Criar terminal pela toolbar; modal com presets de agente
- [V] (4) Agentes: Claude Code, Codex, OpenCode, Gemini CLI, Copilot CLI, shell, CLIs customizados (só presets visuais)
- [V] (4) Nome, ícone, cor, tema e fonte por terminal (aba Aparência)
- [V] (4) Diretório de trabalho por terminal
- [V] (4) Presets de terminal e de agente (Quick Start)
- [V] (4) Renderização GPU (xterm WebGL), Powerline, CJK, padding configurável
- [V] (8) Temas: Sistema, Escuro, Claro, Custom; 30+ esquemas
- [F] Importar esquemas iTerm2 / Ghostty de uma pasta, sem reiniciar
- [V] (8) Seguir aparência do sistema com par de temas claro/escuro
- [F] Buscar no terminal (Ctrl+F), limpar buffer (Ctrl+K)
- [F] Copiar ao selecionar; Smart Copy (Ctrl+Shift+C)
- [F] Aumentar/diminuir fonte; seletor de fonte nativo
- [F] Trava de auto-scroll (Ctrl+Shift+B)
- [F] Caminhos e links clicáveis (Ctrl+clique; Ctrl+Shift+clique abre em portal)
- [F] Arrastar arquivos e imagens para o terminal (com upload via SSH)
- [F] Option como Meta, teclados internacionais, mouse para tmux/Vim, Ctrl+Backspace
- [F] Seleção persiste em streaming; scroll correto em tela alternativa
- [F] Sessões persistentes via tmux; restauração inteligente
- [F] Impedir sono do computador; unload de terminais individuais
- [F] Limite de memória por terminal
- [V] (4) Ponto de atenção quando o terminal para de produzir saída
- [V] (4) Ciclar terminais que precisam de atenção (Ctrl+Shift+A), lista (Ctrl+Alt+A)
- [F] Notificações do sistema que focam o terminal ao clicar
- [V] (4) Papéis (roles): nome, badge colorido, instruções; exemplos Lead, Construtor, Revisor, Testador, Documentador…
- [F] Papéis salvos como CLAUDE.md/AGENTS.md + `role.json` portátil; papéis por workspace
- [F] "Descobrir papéis": escanear `role.json` no diretório e importar
- [V] (4) Seletor de papéis; trocar papel pelo botão direito
- [V] (8) Contas por CLI (layout): várias contas, chave no cofre do sistema, mostra só 4 últimos caracteres
- [V] (8) Anéis de uso (layout): janela de 5h e semanal por provedor/conta, horário de reset
- [V] (7) Prompts salvos (digitar $), globais ou por workspace (PROMPT.md / SKILL.md)
- [F] Skills do app instaladas automaticamente para os agentes
- [F] Revisão de código agentic de diffs selecionados
- [V] (6) Perguntas no chat com respostas selecionáveis

## 6. Chat sobre o terminal
- [V] (6) Face chat e face shell; botão ou Ctrl+J alterna
- [V] (6) Badge de não lidas; "iniciar em modo chat"; divisor ao trocar
- [V] (6) 7 threads por terminal com cores fixas; trocar por bolinhas; travadas durante turno; limpar thread
- [F] Threads sobrevivem a reinício, compactação e troca de CLI
- [F] Agente relê últimos turnos / semana / intervalo
- [V] (6) Linha "working" com saída ao vivo durante o turno
- [V] (6) `/` envia o teclado ao shell
- [V] (6) Esc interrompe o turno (visual)
- [V] (6) Markdown, tabelas copiáveis, código com highlight e copiar, Mermaid, imagens
- [V] (6) Card por arquivo gerado (abrir, prévia, mostrar na pasta, copiar caminho…); arrastar para o canvas
- [V] (6) Selecionar → Citar; buscar na conversa; deletar mensagem; limpar histórico; fonte configurável

## 7. Prompt Composer
- [V] (7) Caixa flutuante sobre qualquer terminal (Ctrl+Shift+P); segue o foco
- [V] (7) `@` menciona terminais, notas, portais, arquivos, @Lead e ações (@Nova Nota, @Novo Portal, @Nova Room)
- [V] (7) Agentes de outro workspace aparecem como "Nome @ Workspace"
- [V] (7) `#` abre o seletor de arquivos
- [V] (7) Colar screenshots, soltar arquivos, clipe; imagens como prévias inclinadas; arquivos como chips
- [V] (7) Colagens grandes (>800 caracteres ou >2 linhas) viram pill ("Texto colado #2 · 42 linhas")
- [V] (7) Rascunho por terminal que sobrevive a Esc e troca de workspace
- [F] Composer vazio deixa setas/Enter/Tab passarem ao terminal
- [V] (7) Enter envia, Shift+Enter nova linha; tamanho do texto ajustável

## 8. Notas
- [V] (4) Nota = arquivo .md fixado no canvas
- [V] (4) Modo cru e formatado (tabelas, títulos, código, negrito, itálico)
- [F] LaTeX nas notas
- [F] Imagens coladas na nota
- [V] (6) Mermaid (flowchart, sequence, class, state, ER, pie, gitgraph…)
- [F] Tabelas: copiar como HTML/RTF/TSV, Markdown, célula
- [V] (4) Travar conteúdo (agente lê mas não escreve)
- [V] (4) Nome automático pela primeira linha ou fixo
- [F] Encadear notas (mapa mental)
- [F] Mover arquivo para caminho próprio; usar .md/.txt externos
- [F] Fontes customizadas
- [F] Agentes registram progresso e decisões automaticamente

## 9. Binders
- [V] (5) Selecionar 2+ notas → "Colocar em Binder"
- [V] (5) Soltar nota dentro adiciona; arrastar aba para fora remove
- [V] (5) Clicar na aba vira a página; hover pré-visualiza; arrastar reordena
- [F] Uma nota só pode estar em um binder (regra)
- [F] Agente conectado acessa todas as páginas
- [V] (5) Travar página individual
- [V] (5) Cor aleatória ou uniforme para páginas
- [V] (5) Binder nomeado persiste vazio (colunas de kanban)

## 10. Conexões (cabos)
- [F] Ligar dois terminais instala skill de conversa entre agentes
- [V] (5) Ligar terminal a nota, portal, binder ou squad
- [V] (5) Criar pela ferramenta de conexão ou Ctrl+L; vários cabos por nó
- [F] Conexão entre workspaces ("Nome @ Workspace")
- [F] Agentes só alcançam pares conectados (regra)
- [V] (5) Estilos: corda com física (padrão) ou circuito (ortogonal, máx. duas curvas)
- [V] (5) Cordas desviam dos nós; clicar para cortar
- [F] Cable ties (Alt + traço curto agrupa cordas)
- [V] (5) Popover de conexões: outra ponta, ir até ela, × remove
- [V] (5) Animação pontilhada quando há troca de mensagens

## 11. Lead (modo gerente)
- [V] (4) Checkbox "Lead" ao criar/editar terminal
- [F] Recrutar: cria terminal conectado com agente e papel adequados
- [F] Conectar recrutas às notas do Lead
- [F] Reatribuir papel e editar prompt (reinicia mantendo posição e conexões)
- [F] Dispensar recruta
- [F] Criar, editar e remover papéis pelo Lead
- [F] Criar workspaces e rooms (permissão do Lead ou do usuário)
- [F] Escolher agente por papel (times mistos)
- [F] Auto-layout dos recrutas
- [F] Recrutar numa conta específica e trocar conta mantendo tudo
- [F] Organizar o time em squads

## 12. Squads
- [V] (6) Selecionar 2+ terminais → Criar Squad; ocupa o lugar de um membro
- [V] (6) Adicionar arrastando, menu ou +
- [V] (6) Remover arrastando para o canvas
- [F] Mover entre squads, reordenar, filtrar, pular por número
- [V] (6) Lista lateral: ponto de atenção / trabalhando; última mensagem e horário
- [V] (6) Lista redimensionável que dobra em coluna de avatares
- [V] (6) Lead fixado no topo como tile grande
- [F] Membros conversam entre si; conectar a squad conecta todos
- [F] Regras: um terminal por squad, mesma room, squad de 1 se dissolve
- [V] (6) Editar nome, ícone e cor; dissolver; deletar
- [F] CLI: squad create/add/remove/dissolve…

## 13. Blueprints
- [V] (7) Salvar seleção como layout com nome, descrição, ícone, cor e prévia
- [F] Guarda nós, notas, URLs, desenhos, grupos, conexões, papéis e comandos de início
- [F] Remove scrollback, estado, SSH/Docker, caminhos absolutos; preenche no destino
- [V] (7) Paleta flutuante (Ctrl+Shift+L): cards com prévia, busca, filtros, arrastar para o canvas
- [F] Editar, atualizar (comparação lado a lado), salvar como arquivo, deletar
- [F] Mesclagem de papéis em conflito
- [F] Compartilhar como arquivo; importar com tela de revisão
- [F] Aviso de segurança: importar executa comandos
- [F] Armazenado como JSON legível

## 14. Árvore de arquivos e editor
- [V] (5) Vários nós de árvore por canvas, cada um com raiz e modo próprios
- [V] (5) Modos: lista, grade com miniaturas, Diff, Grafo de commits, Editor (visual)
- [F] Criar, renomear, mover, deletar; ordenar; fixar; ordem reversa
- [V] (5) Busca por nome (visual); `>` busca dentro dos arquivos
- [F] Busca fuzzy real
- [F] Arrastar arquivo para agente ou canvas
- [V] (5) Badges de status git (mock)
- [F] Links simbólicos, varredura em segundo plano, árvores remotas
- [F] "Abrir com" lembrando o app por extensão
- [F] Editor embutido completo (highlight, buscar/substituir, multi-cursor, go-to-definition…) — provável CodeMirror 6
- [F] Selecionar texto → enviar a agente
- [F] Visualizadores de imagem, vídeo, áudio e PDF
- [F] Diff: citar bloco, follow mode

## 15. Git
- [F] Menu de branch: commit, pull, push, checkout, nova branch, merge, fetch, stash
- [F] Stage/unstage/discard por arquivo e por linha; conflitos
- [F] Diff com highlight; grafo de commits; detalhes; desfazer
- [F] Publicar branch, sincronizar, push com um clique
- [F] git-lfs; erros selecionáveis

## 16. Branch Rooms
- [F] Cada room é um canvas separado com checkout, branch e terminais próprios
- [F] Tipos: git worktree ou cópia independente
- [F] Copy-on-write (APFS, btrfs, XFS); no Windows vira checkout normal
- [F] Criar com nome, branch nova/existente, clonar layout, pasta existente, multi-repo
- [F] Visão geral de todas as rooms com navegação por setas
- [F] Status: trabalhando, bloqueada, pronta para revisão, concluída
- [F] Land: merge local ou Pull Request (gh / glab, sem guardar tokens)
- [F] Acompanhar PRs, pedir ao agente para atender review / corrigir checks
- [F] Merge (commit, squash, rebase); remover room após merge
- [F] Room a partir de um PR
- [F] Provedores: GitHub, GitLab, customizados via JSON
- [F] Hooks Setup / Run / Teardown
- [F] Renomear, deletar, abrir no IDE, copiar caminho, unload
- [F] CLI: room create/list/land/delete/status

## 17. Portais
- [V] (5) Nó de navegador (barra de URL, viewport mock)
- [F] Instância isolada com armazenamento persistente; sessões compartilhadas
- [F] Screenshot, mutar, user-agent, inspetor, auto-retry, localhost, certificados
- [V] (5) Mostrar e redimensionar viewport (presets)
- [F] Modo remoto ou local
- [F] Automação pelo agente (clicar, digitar, ler DOM, console…)
- [F] Design Mode (rabiscar área → perguntar ao agente)
- [F] Dispositivos: emulador Android, celular via USB, Simulador iOS (macOS)
- [F] Seletor de dispositivos; renderização do framebuffer; controles; agente opera o dispositivo

## 18. Computer Use
- [F] Agentes operam outros apps em segundo plano
- [F] Ativar em Settings; helper com permissões do sistema
- [F] Aprovação por agente e por app (Permitir, 1 hora, Negar)
- [F] Cursor nomeado por agente; fila por app
- [F] Item na bandeja com agentes ativos; Stop / Stop All; Revoke
- [F] Control mode com Esc 3× para encerrar
- [X] Bypass de permissões (perigoso; não entra)
- [F] CLI: computer apps/snapshot/click/fill…
- [F] Diferenças por SO (Windows, Linux Xorg/Wayland, macOS)

## 19. Routines
- [V] (8) Prompt + intervalo + terminal alvo (layout da tela)
- [F] Encadear passos com &&
- [F] Pausar, retomar, editar, deletar; indicador ao vivo; histórico
- [F] Casos de uso: testes contínuos, monitoramento, loop de review…

## 20. Ambientes de execução
- [V] (4) Seletor de ambiente no modal de terminal (Local, WSL, SSH, Docker…)
- [F] Local, tmux, WSL (distro/usuário), SSH (~/.ssh/config, teste, túnel), Docker exec, Docker Sandbox, runtime customizado
- [F] Ambiente padrão por workspace e override por terminal
- [F] Porta de ponte, token por terminal, variáveis injetadas
- [F] Sessões persistentes com popover de processos
- [F] Provisionamento automático do CLI, skills e papéis no remoto
- [F] Uploads em /tmp/…-drops/

## 21. Command Bar
- [V] (7) Ctrl+P; busca fuzzy que ignora caixa e acentos
- [V] (7) Indexa terminais, notas, textos, arquivos, portais e workspaces (mock)
- [V] (7) Ações globais: criar terminal/nota/portal/workspace/room, zoom, trocar workspace…
- [V] (7) Ações contextuais por tipo de nó
- [V] (7) Ask…: mandar mensagem a um terminal com prévia da resposta (mock)
- [V] (7) Check…: visão só-leitura da saída de um terminal (mock)
- [V] (7) Listar todos os elementos do workspace (Ctrl+Alt+E) ou de todos

## 22. Digest (opcional)
- [F] Janela flutuante que observa os agentes (Ctrl+Shift+O)
- [F] Notifica quando um agente termina, com resumo e próximos passos
- [F] Responde "o que o agente X está fazendo?" lendo o terminal
- [F] Adiciona itens a uma nota própria; resume notas conectadas
- [F] LLM local (Ollama / llama.cpp), sem nuvem

## 23. Remoto (ORCH Link, Mobile, Server)
- [F] Protocolo documentado (HTTPS/WSS, TLS com pinning, pareamento QR/código, tokens, papéis owner/guest)
- [F] ORCH Mobile: visão dos agentes, aprovar/rejeitar, terminal em stream, chat, push
- [F] ORCH Server headless em Linux (pair, status, doctor, devices…)
- [F] Agentes, cabos e asks entre computadores

## 24. CLI do app (usado pelos agentes)
- [F] notes, arrange, squad, blueprint, presets, room, workspace, hub, portal, routine, notify, ask, list, recruit, computer, debug
- [F] Renomear, mudar ícone e cor de agentes, squads e notas pelo CLI
- [F] Servidor entre agentes que se recupera sozinho (inclusive após sono)

## 25. Organização, backup e configurações
- [F] Backup e restauração com snapshots de hora em hora
- [V] (8) Aparência clara, escura ou do sistema; tamanhos padrão; padrões de novo item
- [V] (8) Todos os atalhos remapeáveis (Settings → Atalhos) — registro central desde o passo 2
- [V] (8) Abas de Settings: Geral, Canvas, Terminal, Notas, Editor, Agentes (Papéis, Contas, Uso, Skills, Controle), Notificações, Atalhos, Link, Toolbar, Dados
- [V] (8) Lista de notificações; contadores de atenção; confirmação ao fechar
- [F] "Reportar problema" com diagnóstico local
- [V] (2) Localização: pt-BR e en desde o início (mais idiomas depois)
- [F] Privacidade: zero telemetria, JSON + Markdown local, sem conta (princípio de arquitetura)

## 26. Fora do escopo
- [X] Licença, trial, Pro e Teams — ORCH é gratuito
- [X] Integração exclusiva com Apple Foundation Models — trocada por LLM local opcional (Digest)
- [X] Spotlight e Liquid Glass — específicos do macOS; podem virar extras opcionais
