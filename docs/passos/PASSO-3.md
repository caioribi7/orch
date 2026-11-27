# Passo 3 — Nós do canvas e organização

Objetivo: os nós além do terminal passam a funcionar de verdade (Nota, Texto, Arquivo/mídia, Grupo,
Binder, Desenho) e o canvas ganha as ferramentas de organização (alinhar, distribuir, Tidy, copiar e
colar, soltar arquivos, exportar imagem). São ~40 itens na SPEC, então o passo foi dividido.

## Decisões
- **Nota = arquivo .md de verdade.** Por padrão fica em
  `~/.orch/workspaces/<id>/notes/<nó>.md`; pode apontar para um .md/.txt externo (do projeto).
  O canvas guarda só o caminho; o texto mora no arquivo (dá para abrir no editor e versionar no git).
- **Editor cru: CodeMirror 6** (MIT; o mesmo do passo 6). **Formatado: markdown-it** (MIT) +
  **KaTeX** (MIT) para LaTeX + **Mermaid** (MIT, carregado só quando a nota tem diagrama) +
  **highlight.js** (BSD) para código. O HTML gerado passa pelo **DOMPurify** (Apache/MPL) antes de
  ir para a tela: nota pode vir de fora, então nada de script.
- **Imagens e mídia pelo protocolo de assets do Tauri** (`convertFileSrc`): o arquivo é lido direto do
  disco pelo WebView, sem passar por JSON (vídeo grande funciona). Imagens coladas na nota vão para
  `notes/assets/` ao lado das notas.
- **Grupo** é um nó `group` com a lista dos membros. Fica atrás deles, só o cabeçalho pega clique
  (o resto "atravessa"), mover o grupo move os membros, grupo com 0–1 membro se dissolve.
- **Copiar/colar** usa o clipboard do sistema com um JSON do ORCH (dá para colar em outro workspace);
  cola na posição do cursor e preserva grupos.

## 3a — esta rodada
1. [x] **Nota**: arquivo .md, modo cru (CodeMirror) e formatado (tabelas, código, LaTeX, Mermaid,
       imagens coladas), travar conteúdo, nome automático pela 1ª linha, abrir .md/.txt externo,
       mover para caminho próprio, fonte; copiar tabela como Markdown/TSV/HTML.
2. [x] **Texto** (multilinha com Shift+Enter, tamanho e cor) e **Arquivo/mídia** (imagem, vídeo,
       áudio, PDF) — criado ao soltar arquivos no canvas ou pelo menu.
3. [x] **Grupo**: Ctrl+G / Ctrl+Shift+G, nome e cor, mover junto, clique atravessa, dissolve com 1,
       duplicar/copiar/colar/desfazer preservam.
4. [x] **Organizar**: alinhar e distribuir (8 ações), Tidy (Ctrl+Shift+T, cicla grade/linha/coluna),
       barra contextual da seleção (alinhar, agrupar, apagar).
5. [x] **Copiar/colar** nós (Ctrl+C/V, na posição do cursor), menu "Adicionar" com presets de
       terminal, duplo clique no vazio abre o "criar aqui", soltar pasta/arquivos no canvas.
6. [x] Testes, app nativo, docs e commits.

## 3b — segunda rodada
1. [x] **Desenho**: formas (retângulo com raio, elipse, losango, triângulo, hexágono, estrela, nuvem,
       seta em bloco), linha e seta, pincel com pressão, Smart Draw, espessura ([ e ]), preenchimento.
2. [x] **Binders**: colocar 2+ notas, soltar nota dentro, arrastar aba para fora, clicar/hover/
       reordenar abas, travar página, cores aleatórias ou uniformes, binder vazio persiste.
3. [x] Exportar canvas (ou seleção) como imagem; padrões de novo elemento; imagem no terminal
       (colar print ou arrastar nó de arquivo); fontes da nota.
4. [x] Testes, app nativo, docs e commits.
- Encadear notas ficou para o passo 4 (precisa dos cabos).

### Decisões do 3b
- **Desenho = um nó por forma/traço**, renderizado em SVG. Os pontos ficam normalizados (0..1) pela
  caixa do nó: redimensionar estica o desenho e mover é só mudar x/y. Clique pega no traço (área de
  clique invisível mais grossa); o vazio dentro da caixa atravessa para o canvas.
- **Pincel com pressão**: o traço é um polígono cheio cuja largura segue a pressão da caneta
  (mouse = largura fixa).
- **Smart Draw** é heurístico e puro (`draw/geometry.ts`, testado): reto e aberto → linha; fechado →
  retângulo (pontos colados nas bordas da caixa), elipse (erro pequeno contra a elipse inscrita),
  triângulo/losango (cantos depois de simplificar com Ramer–Douglas–Peucker); senão fica pincel.
- **Binder**: as páginas são notas comuns que continuam em `nodes`, mas saem de `order`. Como tudo no
  canvas (render, seleção, minimapa, Tidy, enquadrar) usa `order`, elas somem sem código extra. Uma
  função `normalizeBinders` roda em todo commit e garante as regras (uma nota por binder; nota
  escondida sem dono volta ao canvas — é assim que apagar o binder devolve as notas).
- **Exportar imagem** usa `html-to-image` (MIT): clona a camada do mundo num SVG e rasteriza. O
  terminal desenha com WebGL, que não entra na captura; na hora de exportar cada terminal ganha por
  cima uma cópia em texto das linhas visíveis, na mesma fonte e área.
- **Padrões de novo elemento** ficam em `ui.nodeDefaults` (state.json): tamanho, cor e estilo do tipo.

## Resultado do 3a (2026-11-27)
- **Nota**: arquivo `.md` de verdade em `~/.orch/workspaces/<ws>/notes/<id>.md` (ou um `.md`/`.txt`
  externo). Modo cru com CodeMirror 6 e formatado com markdown-it + KaTeX + highlight.js + Mermaid
  (carregado só quando aparece um bloco `mermaid`). HTML passa pelo DOMPurify. Travar, nome
  automático pela 1ª linha (para quando você renomeia), "Salvar como", abrir externo, tamanho da
  fonte, menu de tabela (Markdown / TSV / HTML / célula). Imagem colada vai para `notes/assets/`.
- **Texto** multilinha (Enter confirma, Shift+Enter quebra), tamanho e negrito pelo menu.
- **Arquivo/mídia**: imagem, vídeo, áudio, PDF e cartão "abrir" para o resto, via protocolo de
  assets do Tauri (escopo `~/.orch` + o que você soltar/escolher). Pasta vira o nó "Árvore" com
  o caminho (o editor da árvore entra no passo 6).
- **Grupo**: Ctrl+G / Ctrl+Shift+G, moldura com nome, move junto, dissolve com 1 membro e se ajusta
  sozinho (`normalizeGroups` roda em todo commit).
- **Organizar**: barra em cima da seleção (6 alinhamentos, 2 distribuições, Tidy, agrupar, travar,
  apagar); Tidy (Ctrl+Shift+T) cicla grade → linha → coluna.
- **Copiar/colar** com JSON do ORCH no clipboard (funciona entre workspaces), cola na posição do
  cursor, notas viram cópias com arquivo próprio; colar imagem cria nó de arquivo; colar texto
  cria nota. Duplo clique no vazio abre "criar aqui" com os presets de terminal.
- Soltar arquivos/pastas no canvas cria os nós no ponto do drop.
- Testes: 51 no front (organize + notas) e 20 no Rust.
- Verificado no modo web (Vite): nota com KaTeX/Mermaid/tabela/tarefas, grupo, Tidy, copiar/colar,
  menu de duplo clique. **Não verificado no app nativo**: o Windows (Controle de Aplicativo /
  Smart App Control) bloqueou o `orch.exe` recém-compilado (os error 4551). Ficam para checar no
  nativo: nós de arquivo/mídia, colar imagem na nota, soltar arquivos e "Salvar como".

## Resultado do 3b (2026-11-27)
- **Desenho**: paleta própria quando a ferramenta está ativa (B), 11 formas, cor (7, a primeira segue
  o tema), preenchimento nenhum/suave/sólido, espessura (slider, [ e ]), raio do retângulo, Shift =
  quadrado / 45°. Smart Draw ligado por padrão no pincel. Menu do nó troca cor, preenchimento,
  espessura, raio e ponta dupla da seta.
- **Binders**: "Colocar em Binder" (barra de seleção, menu da nota, Ctrl+Shift+B), "Binder" no menu
  Adicionar, abas coloridas, prévia ao parar o mouse, arrastar para reordenar ou para fora (a nota
  volta ao canvas onde foi solta), arrastar nota para dentro (o binder acende), botão direito na aba
  (travar, renomear, tirar, apagar), nova página, abas da mesma cor. Apagar o binder devolve as notas.
- **Exportar imagem** (menu do canvas, Ctrl+Shift+E): canvas inteiro ou seleção, PNG até 2× de
  densidade, salvar (diálogo) ou copiar. Rust valida extensão (.png/.svg) e caminho absoluto.
- **Padrões de novo elemento**: "Usar como padrão para novo(a) …" e "Restaurar padrão" no menu do nó
  (nota, texto, desenho, terminal, binder…); o Quick Start do terminal usa tema/fonte padrão.
- **Imagem no terminal**: colar um print (Ctrl+V) grava em `~/.orch/workspaces/<ws>/pastes/` e manda o
  caminho ao agente; arrastar um nó de arquivo para cima do terminal faz o mesmo (o nó volta ao lugar).
  Em SSH/Docker o arquivo é copiado antes, como no soltar do passo 2.
- **Fonte da nota**: padrão, serifada, monoespaçada ou qualquer fonte instalada.
- Correções: título automático ignorava imagens/links (`![](…)` virava título); aba do binder não
  trocava num clique rápido (estado lido de um closure antigo — agora num ref).
- Testes: 68 no front (+ Smart Draw, geometria, criação de desenho, binders) e 21 no Rust.
- **Verificado no app nativo** (desta vez o Windows deixou o `orch.exe` rodar): nó de imagem pelo
  protocolo de assets, colar imagem na nota (aparece no modo formatado), colar imagem no terminal
  (caminho chega ao PowerShell), exportar com terminal (texto no lugar do WebGL) e gravar o PNG
  (`.exe` recusado). Desenho, binders e padrões verificados no modo web. Dados de teste apagados.
- Não verificado: o diálogo "Salvar" nativo (precisa de clique humano) e caneta com pressão real
  (testado com eventos sintéticos de pressão).
