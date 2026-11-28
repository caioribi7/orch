# Passo 8 — Configurações e lançamento 1.0

## O que entrou
- **Configurações** (`features/Settings.tsx`, Ctrl+,), com abas:
  - **Geral**: tema, idioma, notificações, manter acordado, skill, cabos e minimapa.
  - **Atalhos**: todos remapeáveis. Clique e aperte as teclas; há aviso de conflito e voltar ao padrão.
  - **Contas**: anéis de uso e limites.
  - **Digest**: servidor, modelo, teste de conexão e aviso ao terminar.
  - **Backup**: cópia de `~/.orch` (sem `backups/` e `rooms/`), guarda os últimos 10. Restaurar faz antes um backup do estado atual.
  - **Sobre**: versão e diagnóstico local, sem nomes nem caminhos. "Reportar problema" copia o diagnóstico e abre uma issue.
- Botões da barra (Command Bar, Configurações) ativos; nenhum "em breve" sobrando nos nós prontos.
- **Empacotamento**:
  - O CLI `orch` vai junto do app como sidecar (`scripts/sidecar.mjs` + `externalBin`).
  - O workflow `release.yml` gera MSI/NSIS, AppImage/deb/rpm e DMG universal num rascunho de release ao enviar uma tag `v*`.
- **Documentação**: README, CONTRIBUTING, CHANGELOG e o protocolo do ORCH Link (`docs/LINK.md`).
- Versão **1.0.0**.

## Decisões
- **Sem auto-update nem assinatura na 1.0:** os dois exigem chaves e certificados pagos ou secretos
  no CI. O release sai como rascunho para publicar à mão.
- **ORCH Link só especificado:** expor terminais na rede é a parte mais sensível do projeto
  (controle remoto de shells). Preferi publicar o protocolo revisável e implementar com calma
  na 1.1 do que entregar algo inseguro.

## Fica para a 1.1
- Servidor ORCH Link no app e binário `orch-server`; Hubs de outro computador.
- Auto-update assinado, assinatura de código, mais idiomas, testes E2E.
