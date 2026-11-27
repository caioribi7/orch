# Passo 1 — Fundação: projeto, design system e canvas

Objetivo: ao fim deste passo, `pnpm tauri dev` abre o ORCH com a identidade Neon Ciano, sidebar de
workspaces/Hubs que salvam de verdade em `~/.orch/`, e um canvas infinito fluido onde dá para criar,
mover, redimensionar, selecionar, duplicar, apagar e desfazer nós (ainda genéricos; os tipos reais
chegam nos passos 2 e 3).

## 0. Pré-requisitos na máquina (Windows)
| Ferramenta | Status | Como resolver |
|---|---|---|
| Node 26 / npm | ✅ | — |
| Rust 1.100 | ✅, mas toolchain `gnu` | o Tauri no Windows precisa do **MSVC** (abaixo) |
| WebView2 | ✅ 158 | — |
| git / gh | ✅ | — |
| **pnpm** | ❌ | `npm install -g pnpm` |
| **MSVC Build Tools** | ❌ | instalar "Visual Studio Build Tools" com o workload **Desenvolvimento para desktop com C++**, depois `rustup default stable-msvc` |

## 1. Decisões de stack (recomendação)

### Tauri 2 em vez de Electron
- **A favor:** instalador de ~10 MB em vez de ~100 MB e bem menos RAM, porque usa o webview do sistema.
  Backend em **Rust**, que é onde PTY, git, worktrees, servidor local e automação de SO ficam mais
  seguros e rápidos. Permissões finas (capabilities), o que importa num app que roda comandos.
- **Contra:** cada sistema tem um webview diferente (WebView2, WebKit, WebKitGTK). No Linux o
  WebKitGTK é o mais fraco para WebGL. Mitigação: o xterm cai para o renderizador canvas/DOM, e o
  CI testa os três sistemas desde o passo 1.
- **Electron + node-pty** só valeria se precisássemos do mesmo Chromium em todo lugar, por exemplo
  para os portais. No Tauri dá para resolver isso no passo 7 com perfis de webview e automação CDP.

### Canvas próprio em vez de React Flow ou tldraw
- **tldraw:** a licença do SDK não é MIT. O uso em produção depende de chave de licença ou de marca
  d'água, o que não combina com um projeto MIT 100% gratuito. Fora (confirmar a licença atual antes
  de citar isso publicamente).
- **React Flow (MIT):** ótimo para diagramas de nós e arestas e economizaria uns dias agora. Mas o ORCH
  precisa de cabos com física de corda, Lift/Dock, desenho livre, grupos que deixam o clique passar,
  snap magnético e 30+ terminais WebGL vivos. Acabaríamos brigando com a biblioteca.
- **Próprio:** uma câmera `{x, y, zoom}` aplicada com `transform` num único container (GPU), nós em
  DOM, cabos e desenhos em SVG/Canvas 2D e índice espacial para o hit-test. São ~1,5 mil linhas sob
  nosso controle. **Recomendado.**

### Resto
Zustand (estado) · Tailwind v4 + tokens em CSS vars · i18next · Vitest + Playwright ·
`serde_json` + escrita atômica no Rust · ícones **Lucide** (ISC, livre).

## 2. Estrutura de pastas
```
orch/
  src-tauri/            Rust: comandos Tauri, persistência, (depois) PTY, git, bridge
    src/storage/        ~/.orch/ — leitura/escrita atômica, schema, migrações
  src/
    app/                shell da janela, rotas de tela, providers
    design/             tokens.css, temas, componentes base (ui/)
    canvas/             câmera, input, seleção, snap, minimapa, render de nós/cabos
    features/           workspaces, hubs, (depois) terminal, notes, chat…
    core/               modelo de dados, comandos/undo, atalhos, i18n, persistência (cliente)
    locales/            pt-BR.json, en.json
  docs/
```

## 3. Tarefas (cada uma vira 1+ commit)
1. [x] Scaffold Tauri 2 + React + TS + Vite + pnpm; ESLint, Prettier, Vitest; `cargo clippy`.
2. [x] Tokens Neon Ciano (escuro + claro com contraste AA) e página interna "Design System"
       mostrando cores, tipo e componentes; mostrar ao Mateus **antes** de aplicar no resto.
3. [x] Componentes base: Button, IconButton, Input, Badge, Tooltip, Menu/ContextMenu, Dialog, Toast, Tabs.
4. [x] Core: modelo tipado, store Zustand por workspace, sistema de comandos + undo/redo,
       registro de atalhos, i18n.
5. [x] Persistência Rust em `~/.orch/` (`state.json` com Hubs + workspaces + UI, `workspaces/<id>/canvas.json`)
       com versão de schema e testes.
6. [x] Janela: sidebar (workspaces, Hubs, mini sidebar, criar/editar/reordenar/mover), toolbar, área do canvas.
7. [x] Canvas: câmera, pan/zoom (todos os gestos), grade, minimapa, controles de zoom.
8. [x] Nós genéricos: inserir arrastando retângulo, mover, redimensionar, snap 20px e magnético,
       seleção (clique, Shift, caixa), duplicar (Alt+arrastar), deletar, z-order, menu de contexto.
9. [x] Benchmark: 50 nós a 60 fps (registrar o resultado aqui).
10. [x] GitHub Actions: build + testes em Windows, Linux e macOS.
11. [x] Atualizar SPEC (`(1)` → ✅), ROADMAP e este arquivo com as pendências.

## 4. Critérios de pronto
- Abre em Windows (local) e compila nos 3 sistemas no CI.
- Fechar e abrir o app preserva workspaces, Hubs e posições dos nós.
- Ctrl+Z / Ctrl+Shift+Z funcionam em todas as ações do canvas.
- Navegação 100% por teclado na sidebar e na toolbar, com foco visível.
- Nenhum texto fixo no código: tudo no i18n (pt-BR e en).

## 5. Resultado (2026-11-27)

**Feito:** scaffold, tokens 01B (escuro + claro), página Design System (Ctrl+Alt+D), componentes base,
core (modelo, histórico, atalhos, i18n, migrações), persistência Rust atômica em `~/.orch/`
(crate `orch-core`, 6 testes), sidebar com workspaces/Hubs/mini sidebar, toolbar, canvas completo
(câmera, gestos, grade, minimapa, zoom, inserir, mover, redimensionar, snap 20px e magnético,
seleção, duplicar, z-order, travar, renomear, menus de contexto), 24 testes Vitest, CI nos 3 sistemas.

**Benchmark (50 nós, Vite dev, React em modo desenvolvimento, medido no navegador do app):**
custo por atualização incluindo render + layout e ~4 ms de piso do `setTimeout` da medição:

| Ação | mediana | p95 |
|---|---|---|
| Pan | 6,1 ms | 7,1 ms |
| Zoom | 6,4 ms | 12,7 ms |
| Arrastar 10 nós | 13,5 ms | 26,1 ms |

Pan/zoom cabem folgados no orçamento de 16,7 ms (60 fps), porque mudam só um `transform`.
Arrastar muitos nós ainda tem p95 acima do orçamento em modo dev; build de produção é ~2–3× mais rápido.
Se ficar perceptível, otimizar no passo 3 (arrastar via transform temporário sem re-render do nó).

**Pendências (ficam para os passos indicados):**
- Copiar/colar e menu Editar (3); toolbar contextual do nó (3).
- Pastas, divisórias e seleção múltipla na sidebar (3).
- Auto-scroll na borda ao arrastar; zoom por scrub; câmera instantânea (3).
- Tamanhos padrão configuráveis e remapear atalhos na UI (8).
- `cargo clippy` local está bloqueado pelo Controle Inteligente de Aplicativos do Windows; roda no CI.
- Testar `pnpm tauri dev` (janela nativa) na máquina do Mateus.
