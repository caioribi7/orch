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

## 3b — próxima rodada
- **Binders** (abas, arrastar dentro/fora, travar página, kanban, cores).
- **Desenho**: formas (retângulo, hexágono, estrela, nuvem, setas), setas/fluxos, pincel com pressão,
  Smart Draw, espessura ([ e ]), raio de canto e preenchimento.
- Exportar canvas como imagem; padrões de novo elemento; soltar imagem no terminal envia ao agente;
  encadear notas (depende dos cabos do passo 4).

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
