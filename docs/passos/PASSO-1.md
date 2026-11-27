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
1. [ ] Scaffold Tauri 2 + React + TS + Vite + pnpm; ESLint, Prettier, Vitest; `cargo clippy`.
2. [ ] Tokens Neon Ciano (escuro + claro com contraste AA) e página interna "Design System"
       mostrando cores, tipo e componentes; mostrar ao Mateus **antes** de aplicar no resto.
3. [ ] Componentes base: Button, IconButton, Input, Badge, Tooltip, Menu/ContextMenu, Dialog, Toast, Tabs.
4. [ ] Core: modelo tipado, store Zustand por workspace, sistema de comandos + undo/redo,
       registro de atalhos, i18n.
5. [ ] Persistência Rust em `~/.orch/` (workspaces.json, hubs.json, `workspaces/<id>/canvas.json`)
       com versão de schema e testes.
6. [ ] Janela: sidebar (workspaces, Hubs, mini sidebar, criar/editar/reordenar/mover), toolbar, área do canvas.
7. [ ] Canvas: câmera, pan/zoom (todos os gestos), grade, minimapa, controles de zoom.
8. [ ] Nós genéricos: inserir arrastando retângulo, mover, redimensionar, snap 20px e magnético,
       seleção (clique, Shift, caixa), duplicar (Alt+arrastar), deletar, z-order, menu de contexto.
9. [ ] Benchmark: 50 nós a 60 fps (registrar o resultado aqui).
10. [ ] GitHub Actions: build + testes em Windows, Linux e macOS.
11. [ ] Atualizar SPEC (`(1)` → ✅), ROADMAP e este arquivo com as pendências.

## 4. Critérios de pronto
- Abre em Windows (local) e compila nos 3 sistemas no CI.
- Fechar e abrir o app preserva workspaces, Hubs e posições dos nós.
- Ctrl+Z / Ctrl+Shift+Z funcionam em todas as ações do canvas.
- Navegação 100% por teclado na sidebar e na toolbar, com foco visível.
- Nenhum texto fixo no código: tudo no i18n (pt-BR e en).
