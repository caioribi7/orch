<p align="center">
  <img src="docs/brand/logo-v2/rastro/icone-app.svg" width="96" height="96" alt="ORCH">
</p>

<h1 align="center">ORCH</h1>

<p align="center">
  <strong>Orquestre agentes de IA de programação numa tela infinita.</strong><br>
  Claude Code, Codex, OpenCode, Gemini CLI e qualquer outro CLI rodando lado a lado em terminais
  reais, ligados por cabos, com notas, arquivos, git e navegador no mesmo canvas.
</p>

<p align="center">
  <a href="https://github.com/caioribi7/orch/releases">Baixar</a> ·
  <a href="docs/SPEC.md">Funcionalidades</a> ·
  <a href="docs/ROADMAP.md">Roadmap</a> ·
  <a href="CONTRIBUTING.md">Contribuir</a>
</p>

---

- **Gratuito e open source** (MIT). Sem conta e sem paywall.
- **Zero telemetria.** Tudo fica em `~/.orch/`, em JSON e Markdown que dá para ler e versionar.
- **Windows, Linux e macOS** com o mesmo código (Tauri 2 + React).
- **Sem agente próprio.** O ORCH abre terminais de verdade e roda os CLIs que você já tem instalados.

## O que dá para fazer

| | |
|---|---|
| **Terminais reais** | PTY nativo, render WebGL, Lift (tela cheia), dock, hibernar; tmux, WSL, SSH e Docker |
| **Cabos** | ligue agentes, notas e binders; os agentes conversam pelo CLI `orch` (`orch ask Reviewer "…"`) |
| **Lead e Squads** | um agente gerente recruta e coordena um time; squads agrupam agentes num chat |
| **Notas e Binders** | Markdown com imagens, matemática e Mermaid; pastas de notas com abas |
| **Chat, Composer, Command Bar** | `Ctrl+J`, `Ctrl+Shift+P`, `Ctrl+P` |
| **Blueprints e Rotinas** | layouts reutilizáveis; prompts agendados |
| **Código** | árvore de arquivos, editor (CodeMirror), diff com stage por linha, grafo de commits |
| **Branch Rooms** | cópia isolada (worktree ou clone) para cada agente; Land por merge, squash, rebase ou PR |
| **Portal** | navegador dentro do canvas; agentes mudam o endereço com `orch portal open` |
| **Contas** | várias contas por CLI (pastas de configuração separadas) com anéis de uso |
| **Instalar agentes** | instala Claude Code, Codex, OpenCode, Gemini CLI e Copilot CLI pela fonte oficial, num terminal à vista, mostrando o que é grátis e o que é pago |
| **Loja de skills** | busca no [skills.sh](https://skills.sh), mostra instalações e auditorias de segurança e instala com o CLI oficial (`Ctrl+Alt+K`) |
| **Digest** | resumo do que cada agente fez, com LLM **local** (Ollama). Nada vai para a nuvem |
| **Aparência** | tema claro/escuro e uma cor de destaque à sua escolha (branco, vermelho, azul, rosa, verde ou própria) |
| **Configurações** | atalhos remapeáveis, backup com snapshots, auto-update assinado, diagnóstico local |

## Instalar

Baixe o instalador do seu sistema em [Releases](https://github.com/caioribi7/orch/releases)
(`.msi`/`.exe` no Windows, `.dmg` no macOS, `.AppImage`/`.deb`/`.rpm` no Linux). Depois da primeira
instalação o app se atualiza sozinho: ele baixa o `latest.json` público da última release e só
instala pacotes com a assinatura do projeto.

Os instaladores ainda não têm certificado de código. Na primeira abertura o Windows (SmartScreen) ou
o macOS (Gatekeeper) podem pedir confirmação.

## Atalhos principais

| Atalho | Ação |
|---|---|
| `Ctrl+P` | Command Bar |
| `Ctrl+Shift+P` | Prompt Composer |
| `Ctrl+J` | Chat do terminal |
| `Ctrl+L` | Conectar os selecionados |
| `Ctrl+Alt+R` | Branch Rooms |
| `Ctrl+Alt+B` / `Ctrl+Alt+O` | Blueprints / Rotinas |
| `Ctrl+Alt+K` | Loja de skills |
| `Ctrl+Shift+O` | Digest |
| `Ctrl+,` | Configurações (todos os atalhos são remapeáveis lá) |

No macOS, `Ctrl` = `⌘`.

---

## Arquitetura

O ORCH é um app [Tauri 2](https://tauri.app): um processo nativo em **Rust** cuida de tudo que
precisa do sistema operacional (terminais, arquivos, processos, rede local) e uma **webview** com
**React + TypeScript** desenha a interface. Os dois conversam por comandos `invoke` (front → Rust) e
eventos/canais (Rust → front).

```mermaid
flowchart LR
  subgraph UI["Webview · React + TypeScript"]
    Canvas["Canvas<br/>(nós, cabos, câmera)"]
    Stores["Stores Zustand<br/>app · canvas · notas"]
    XTerm["xterm.js<br/>(WebGL)"]
    Bridge["Bridge listener<br/>(comandos do orch)"]
  end
  subgraph Rust["Processo nativo · Rust (src-tauri)"]
    Cmds["Comandos Tauri<br/>(lib.rs)"]
    Core["orch-core<br/>pty · storage · files · proc · bridge"]
  end
  Disk[("~/.orch/<br/>JSON + Markdown")]
  CLI["CLI orch<br/>(sidecar)"]
  Agents["Agentes<br/>claude · codex · gemini…"]

  Canvas <--> Stores
  Stores -- "invoke storage_*" --> Cmds
  XTerm -- "pty_write / pty_resize" --> Cmds
  Cmds -- "Channel (bytes do PTY)" --> XTerm
  Cmds --> Core
  Core --> Disk
  Core -- "spawn no PTY" --> Agents
  Agents -- "orch ask / note / portal" --> CLI
  CLI -- "HTTP 127.0.0.1 + token" --> Core
  Core -- "evento orch://bridge" --> Bridge
  Bridge --> Stores
```

### Pastas

```
orch/
├─ src/                      Front-end (React + TS)
│  ├─ app/                   Casca do app: App.tsx, barra de ferramentas, tema e accent
│  ├─ canvas/                Motor do canvas: câmera, nós, seleção, snap, minimapa
│  │  ├─ cables/             Cabos (física de corda, arestas, popover de conexões)
│  │  └─ draw/               Ferramenta de desenho (formas e setas)
│  ├─ terminals/             Sessões xterm, presets de agentes, papéis, temas de terminal
│  ├─ bridge/                Comandos que o CLI `orch` chama (ask, note, portal, hub…)
│  ├─ notes/                 Notas em Markdown (editor CodeMirror + renderização)
│  ├─ code/                  Árvore de arquivos, editor, git, Branch Rooms
│  ├─ portal/                Navegador dentro do canvas
│  ├─ features/              Telas maiores: Command Bar, Chat, Composer, Digest, Blueprints,
│  │                         Rotinas, Configurações, auto-update, sidebar de workspaces
│  ├─ state/                 Stores Zustand e persistência em disco
│  ├─ core/                  Modelo de dados, migrações, atalhos, i18n, acesso a storage
│  ├─ design/                Tokens (tokens.css), accent, logo, componentes base (ui/)
│  └─ locales/               Textos da interface: pt-BR.json e en.json
├─ src-tauri/                Processo nativo (Rust)
│  ├─ src/lib.rs             Registro dos comandos Tauri e plugins
│  ├─ crates/orch-core/      Lógica testável sem Tauri: PTY, storage, bridge, arquivos…
│  ├─ crates/orch-cli/       O CLI `orch` que os agentes usam (vira sidecar do app)
│  ├─ icons/                 Ícones do app (gerados de docs/brand/logo-v2/rastro/icone-app.png)
│  └─ tauri.conf.json        Janela, bundle, updater, sidecar
├─ scripts/sidecar.mjs       Compila o `orch` e o coloca onde o Tauri espera
├─ docs/                     SPEC, ROADMAP, BRAND, protocolo ORCH Link, planos de cada passo
└─ .github/workflows/        CI (lint, testes, cargo) e Release (builds assinados + latest.json)
```

### Processo nativo (Rust)

O Rust fica dividido em dois crates para que a lógica seja testável sem abrir uma janela:

- **`orch-core`** concentra tudo que fala com o sistema:
  - `pty.rs`: abre pseudoterminais com [`portable-pty`](https://crates.io/crates/portable-pty)
    (ConPTY no Windows, `openpty` no Unix). Os bytes de saída vão para a webview por um
    `tauri::ipc::Channel`, em lotes, sem passar por JSON a cada tecla.
  - `storage.rs`: leitura e escrita em `~/.orch/`. A escrita é atômica (grava num `.tmp` e
    renomeia), então uma queda no meio não corrompe o arquivo anterior.
  - `bridge.rs`: a **ORCH Bridge** (detalhes abaixo).
  - `files.rs`, `proc.rs`, `project.rs`: árvore de arquivos, busca, processos (git, gh), e o bloco
    de instruções sincronizado com `CLAUDE.md`/`AGENTS.md` do projeto.
  - `agents.rs`, `skills.rs`, `power.rs`: detecção de CLIs no PATH, instalação da skill `orch` nos
    agentes e "manter o computador acordado".
- **`src-tauri/src/lib.rs`** só registra os comandos (`storage_*`, `pty_*`, `fs_*`, `proc_*`,
  `bridge_*`…) e os plugins oficiais: updater, notificação, diálogo, opener e process.

### ORCH Bridge e o CLI `orch`

É assim que um agente fala com outro. Quando o ORCH abre um terminal, ele injeta no ambiente:

| Variável | Conteúdo |
|---|---|
| `ORCH_TERMINAL_ID` | id do nó no canvas |
| `ORCH_TOKEN` | `HMAC-SHA256(segredo, id do nó)`; o segredo fica em `~/.orch/bridge.key` |
| `ORCH_BRIDGE` | `http://127.0.0.1:<porta>` (porta aleatória, também gravada em `~/.orch/bridge.json`) |
| `ORCH_HOME` | a pasta `~/.orch` |

1. O agente roda, por exemplo, `orch ask Reviewer "revisa o PR"`.
2. O CLI (`orch-cli`) só repassa os argumentos: `POST /v1/call` com o token.
3. O servidor do `orch-core` confere o token e emite o evento `orch://bridge` para a webview.
4. `src/bridge/commands.ts` decide o que fazer, aplicando a regra principal: **um nó só alcança
   quem está ligado a ele por cabo** (ou que ele mesmo criou, no caso do Lead).
5. A resposta volta pelo mesmo caminho e o CLI imprime no terminal do agente.

O servidor escuta só em `127.0.0.1`; nada do ORCH fica exposto na rede.

### Rede

O ORCH só acessa a internet em três casos, todos visíveis: o auto-update (baixa o `latest.json`
público do GitHub), a loja de skills (busca e auditorias em `https://skills.sh/api/*`, o único
endereço que o plugin HTTP pode acessar) e as instalações que você dispara, que rodam num terminal à
vista.

### Front-end

- **Estado:** três stores [Zustand](https://zustand.docs.pmnd.rs):
  - `appStore` guarda Hubs, workspaces, papéis e preferências e vai para `~/.orch/state.json`;
  - `canvasStore` guarda os nós, a câmera e a seleção de cada workspace (com histórico para desfazer),
    e vai para `workspaces/<id>/canvas.json`;
  - `noteStore` guarda o conteúdo das notas em arquivos `.md` dentro da pasta do workspace.

  `state/persist.ts` grava com debounce e força a gravação ao fechar a janela. Cada arquivo tem
  `version`; `core/migrations.ts` converte formatos antigos e nunca apaga passos de migração.
- **Canvas:** sem biblioteca de grafo. O mundo inteiro é um elemento com
  `transform: translate(x, y) scale(zoom)`, então mover e dar zoom só muda esse transform e a GPU
  faz o resto, sem re-renderizar os nós. Os cabos são SVG com uma física de corda simples
  (`cables/physics.ts`). A meta é 60 fps com 30+ nós.
- **Terminais:** `terminals/sessions.ts` mantém um registro de terminais vivos **fora do React**. O
  xterm e o processo continuam rodando quando o nó sai da tela ou você troca de workspace; o nó só
  "empresta" o elemento.
- **Atalhos:** todos declarados em `core/shortcuts.ts` com um id estável. As telas registram só o
  que fazer; remapear é trocar a tecla no registro.
- **i18n:** `react-i18next` com `locales/pt-BR.json` e `locales/en.json`. Nenhum texto de interface
  fica fixo no código.
- **Design:** `design/tokens.css` define os tokens (`--orch-*`) dos temas claro e escuro e os
  expõe ao Tailwind v4 (`bg-surface`, `text-fg-2`…). A interface é preto e branco; a única cor é o
  accent que o usuário escolhe, aplicado em tempo real por `design/accent.ts`. Identidade completa
  em [docs/BRAND.md](docs/BRAND.md).
- **Rodando no navegador:** fora do Tauri (`pnpm dev`) o storage cai para o `localStorage`, então
  dá para trabalhar na interface sem compilar o Rust (os terminais não abrem).

### Dados em `~/.orch/`

```
~/.orch/
├─ state.json                    Hubs, workspaces, papéis, preferências
├─ workspaces/<id>/canvas.json   Nós e câmera de cada workspace
├─ workspaces/<id>/notes/        Notas em Markdown (uma por arquivo)
├─ roles/<id>.md                 Instruções dos papéis (lidas pelos agentes)
├─ rooms/                        Pastas das Branch Rooms
├─ backups/                      Snapshots automáticos (a cada hora, se ligado)
├─ bridge.key / bridge.json      Segredo e porta da ORCH Bridge
└─ …
```

Tudo é texto legível. Dá para fazer backup copiando a pasta.

### Build, CI e releases

- **CI** (`.github/workflows/ci.yml`): lint, typecheck, Vitest, build, `cargo test -p orch-core` e
  `cargo clippy` em Windows, Linux e macOS.
- **Release** (`.github/workflows/release.yml`): numa tag `v*`, compila o sidecar `orch` e os
  instaladores para Windows, Linux e macOS (universal), assina os pacotes do updater com a chave do
  projeto e publica o `latest.json` que o auto-update consulta.

## Rodar a partir do código

Pré-requisitos: Node 22+, pnpm, Rust estável e as
[dependências do Tauri](https://tauri.app/start/prerequisites/) do seu sistema.

```bash
pnpm install
pnpm tauri dev        # app desktop (compila o CLI orch antes, sozinho)
pnpm dev              # só a interface, no navegador (sem terminais)
pnpm typecheck && pnpm lint
pnpm test             # testes do front (Vitest)
cd src-tauri && cargo test -p orch-core
```

Para gerar os ícones a partir da logo: `pnpm tauri icon docs/brand/logo-v2/rastro/icone-app.png`.

## Documentação

- [docs/SPEC.md](docs/SPEC.md): todas as funcionalidades
- [docs/ROADMAP.md](docs/ROADMAP.md): os passos e o status
- [docs/BRAND.md](docs/BRAND.md): identidade visual (Mono + logo Rastro)
- [docs/LINK.md](docs/LINK.md): protocolo ORCH Link (acesso remoto)
- [docs/SEGURANCA-INSTALACAO.md](docs/SEGURANCA-INSTALACAO.md): como o ORCH instala agentes e skills com segurança
- [CHANGELOG.md](CHANGELOG.md): o que mudou em cada versão
- [CONTRIBUTING.md](CONTRIBUTING.md): como contribuir

## Licença

[MIT](LICENSE). A fonte Geist é distribuída sob a SIL Open Font License.
