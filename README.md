# ORCH

**Orquestre agentes de IA de programação numa tela infinita.** Claude Code, Codex, OpenCode,
Gemini CLI e qualquer outro CLI rodam lado a lado em terminais reais, ligados por cabos, com notas,
arquivos, git e navegador no mesmo canvas.

- **Gratuito e open source** (MIT). Sem conta, sem paywall.
- **Zero telemetria.** Tudo fica em `~/.orch/`, em JSON e Markdown legíveis.
- **Windows, Linux e macOS** no mesmo código (Tauri 2 + React).
- O ORCH não traz agente próprio: ele roda os CLIs que você já tem instalados.

## O que dá para fazer
| | |
|---|---|
| **Terminais reais** | PTY nativo, WebGL, Lift, dock, hibernar, tmux/WSL/SSH/Docker |
| **Cabos** | ligue agentes, notas e binders; agentes conversam pelo CLI `orch` (`orch ask Reviewer "…"`) |
| **Lead e Squads** | um agente gerente recruta e coordena um time; squads agrupam agentes |
| **Notas e Binders** | Markdown com imagens, pastas de notas com abas |
| **Chat, Composer, Command Bar** | Ctrl+J, Ctrl+Shift+P, Ctrl+P |
| **Blueprints e Rotinas** | layouts reutilizáveis; prompts agendados com `&&` |
| **Código** | árvore de arquivos, editor (CodeMirror), diff com stage por linha, grafo, menu do branch |
| **Branch Rooms** | cópias isoladas (worktree/clone) para cada agente; Land por merge, squash, rebase ou PR |
| **Portal** | navegador dentro do canvas; agentes mudam o endereço com `orch portal open` |
| **Contas** | várias contas por CLI (pastas de configuração separadas) com anéis de uso |
| **Digest** | resumos do que cada agente fez, com LLM **local** (Ollama) |
| **Configurações** | atalhos remapeáveis, backup com snapshots, diagnóstico local |

## Instalar
Baixe o instalador da sua plataforma em [Releases](https://github.com/caioribi7/orch/releases).
Os instaladores ainda não são assinados: na primeira abertura o Windows (SmartScreen) ou o macOS
(Gatekeeper) podem pedir confirmação.

## Rodar a partir do código
Pré-requisitos: Node 22+, pnpm, Rust estável e as
[dependências do Tauri](https://tauri.app/start/prerequisites/) do seu sistema.

```bash
pnpm install
pnpm tauri dev        # app desktop
pnpm test             # testes (Vitest)
cd src-tauri && cargo test -p orch-core
```

## Atalhos principais
| Atalho | Ação |
|---|---|
| Ctrl+P | Command Bar |
| Ctrl+Shift+P | Prompt Composer |
| Ctrl+J | Chat do terminal |
| Ctrl+L | Conectar selecionados |
| Ctrl+Alt+R | Branch Rooms |
| Ctrl+Alt+B / Ctrl+Alt+O | Blueprints / Rotinas |
| Ctrl+Shift+O | Digest |
| Ctrl+, | Configurações (todos os atalhos são remapeáveis lá) |

No macOS, Ctrl = ⌘.

## Documentação
- [docs/ROADMAP.md](docs/ROADMAP.md): os 8 passos e o status
- [docs/SPEC.md](docs/SPEC.md): todas as funcionalidades
- [docs/LINK.md](docs/LINK.md): protocolo ORCH Link (remoto)
- [CONTRIBUTING.md](CONTRIBUTING.md): como contribuir

## Licença
[MIT](LICENSE).
