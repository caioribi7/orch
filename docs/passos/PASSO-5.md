# Passo 5 — Conversa: Chat, Composer, Command Bar, Blueprints, Rotinas

## Plano
1. Funções puras primeiro (`src/features/pure.ts`, testadas): busca fuzzy sem acento, extração
   da resposta do agente, pílulas de colagem, `&&` das rotinas, limpeza de Blueprints.
2. Um módulo de I/O com o terminal (`agentIO.ts`): manda o texto e espera a resposta, que termina
   quando o terminal pede atenção ou fica 6 s quieto. Chat, Command Bar e Rotinas usam esse módulo.
3. Cada tela é um "host" montado no App com um store próprio (abre e fecha por atalho).

## O que entrou
| Função | Atalho | Arquivo |
|---|---|---|
| Command Bar: nós de todos os workspaces, workspaces e ações; `>` = só ações; Tab = Perguntar, Alt+Enter = Espiar | Ctrl+P / Ctrl+K | `features/CommandBar.tsx` |
| Elementos do workspace atual | Ctrl+Alt+E | idem |
| Prompt Composer: rascunho por terminal, `@` nós, `#` arquivos, `$` prompts salvos, pílula para colagem grande, Enter manda, vazio passa teclas | Ctrl+Shift+P | `features/Composer.tsx` |
| Modo chat: turnos capturados do buffer, 7 conversas por terminal (`workspaces/<ws>/chat/<id>.json`), Markdown, "trabalhando…", Esc interrompe, `/` vai direto, busca, citar, apagar, limpar | Ctrl+J | `features/Chat.tsx` |
| Blueprints em `~/.orch/blueprints/`: salvar, aplicar (centrado), importar com revisão e aviso, exportar, apagar, papéis mesclados | Ctrl+Alt+B | `features/Blueprints.tsx` |
| Workspace em arquivo `.orch` (exportar/importar com a mesma revisão) | Ctrl+Alt+X / Ctrl+Alt+I | idem |
| Rotinas: a cada N min, passos com `&&`, pausar/retomar, rodar agora, histórico, selo no terminal; CLI `orch routine` | Ctrl+Alt+O | `features/Routines.tsx` |

As ações da Command Bar vêm do registro central de atalhos (`setActionHandlers` em
`core/shortcuts.ts`), então toda ação nova com atalho já aparece lá.

## Decisões
- **Por que capturar a resposta do buffer?** O ORCH não tem agente próprio: só vê o que o CLI
  escreve no terminal. `extractReply` tira o eco do prompt, as molduras da TUI e a caixa de entrada
  vazia. Não é perfeito para toda TUI, mas não depende de nenhuma API de fornecedor.
- **Blueprint sem nada pessoal:** env (ssh/docker), persistência tmux e caminhos absolutos de fora da
  pasta somem; os de dentro viram relativos (`./src`) e são resolvidos no destino.
- **Importar sempre passa por revisão:** um arquivo de outra pessoa pode trazer comandos que rodam ao
  abrir o terminal. A tela lista esses comandos antes de importar.

## Pendências (para depois)
- Anexos/screenshots no Composer e cards de arquivo/Mermaid no chat.
- Rotina só roda com o terminal aberto no app (sem agendador do sistema).
