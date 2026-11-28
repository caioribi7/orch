# Passo 7 — Portais, Digest e contas

## O que entrou
- **Portal** (`features/PortalBody.tsx`): nó navegador num iframe em sandbox.
  - Barra de endereço que entende `localhost:3000`, domínios e buscas.
  - Recarregar e abrir no navegador do sistema.
  - Tamanhos de tela: cheia, desktop, tablet e celular.
  - Agentes ligados mudam o endereço com `orch portal open <portal> <url>`, e `orch portal list` lista os portais.
- **Contas por CLI** (`features/accounts.ts`): cada conta é uma pasta de configuração própria.
  - O agente recebe a pasta pela variável que já entende: `CLAUDE_CONFIG_DIR` (Claude Code) ou `CODEX_HOME` (Codex).
  - Conta escolhida por terminal, nas configurações do terminal, ou com `orch recruit … --account <nome>`.
  - Anéis de uso por conta (janela de 5 h e de 7 dias) com limites definidos pelo usuário; `orch account list` mostra o uso.
- **Digest** (`features/Digest.tsx`, Ctrl+Shift+O): resumos com LLM **local** (API do Ollama).
  - Resume um agente ou responde "o que o X está fazendo?".
  - Opcional: notificação com resumo quando um agente termina.

## Decisões
- **Contas sem guardar segredo:** em vez de pedir a chave e guardá-la num cofre, cada conta tem a
  própria pasta de configuração e o login é feito no próprio CLI. O ORCH nunca toca em credencial,
  e assim funciona igual nos três sistemas.
- **Uso estimado:** os provedores não expõem o uso real para CLIs, então o ORCH conta os prompts
  que ele mesmo enviou. Os limites dos anéis são do usuário.
- **Portal em iframe:** é simples e funciona em todo SO. O custo é que sites com `X-Frame-Options`
  não abrem embutidos (para esses, há "abrir no navegador").

## Fica para depois da 1.0 (alto risco técnico, dependente de SO)
- Automação do portal pelo agente (CDP: clicar, digitar, ler DOM) e Design Mode.
- Dispositivos (emulador Android/adb, Simulador iOS).
- Computer Use (UIA/AT-SPI/AX) com aprovação por app.
