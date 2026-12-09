# Changelog

## 1.2.2
- Terminais não aparecem mais como "processo terminou (código 1)" depois de reiniciar, hibernar ou reabrir: o aviso do processo antigo era aplicado ao novo.

## 1.2.1
- Os pontos da grade do canvas não tremem mais ao dar zoom.
- Primeira versão publicada com auto-update (a 1.2.0 não chegou a ser publicada).

## 1.2.0
- Nova identidade visual: tema Mono (preto e branco) com cor de destaque escolhida em
  Configurações → Geral (Branco, Vermelho, Azul, Rosa, Verde ou própria), cantos quase retos,
  fontes Geist, logo Rastro na barra lateral e ícone próprio do app.
- Instalar agentes pelo Quick Start: Claude Code, Codex, OpenCode, Gemini CLI e Copilot CLI pela
  fonte oficial, num terminal à vista, com selo grátis / plano grátis / pago.
- Loja de skills (Ctrl+Alt+K) com o skills.sh: busca, instalações, auditorias de segurança e
  instalação pelo CLI oficial `skills` (versão fixa, sem telemetria).
- Menu de contexto não sai mais da tela.
- Auto-update assinado: o app procura versão nova ao abrir e a cada 6 h, avisa com o botão
  "Atualizar", baixa, confere a assinatura e reinicia. Botão "Procurar atualizações" em Sobre e
  opção para desligar em Geral. (Linux: só no AppImage; .deb/.rpm atualizam pelo pacote.)

## 1.1.0
- Portal com navegador real (Chrome/Edge headless via CDP): perfil isolado e persistente,
  screenshot, inspetor, user-agent, Design Mode e automação pelo agente (`orch portal click/type/…`).
- Dispositivos no portal: emulador Android, celular por USB (adb) e Simulador iOS (`orch device …`).
- Computer Use (desligado por padrão): aprovação por agente e app, fila por app, Parar tudo e Esc 3×.
- Árvore de arquivos: Quick Look (Espaço), ordenar/fixar/mover, busca fuzzy, varredura em segundo
  plano, conflitos (nosso/deles), detalhes de commit, desfazer commit, citar bloco do diff.
- Editor com multi-cursor. Rooms com copy-on-write, branch existente, renomear, provedores customizados
  e "pedir ao agente para atender o review".
- Chat com respostas clicáveis, cards de arquivo, badge de não lidas e `orch chat`. Composer cola
  imagens e aceita arquivos. Blueprints da seleção, com busca, renomear e atualizar.
- Command Bar com ações por tipo de nó e "Abrir no editor". Digest resume notas e escreve na nota Digest.
- Trava de auto-scroll do terminal (Ctrl+Alt+L), Ctrl+Shift+clique abre link num portal.
- Backup automático a cada hora, confirmação ao fechar e `orch presets|blueprint|debug`.

## 1.0.0
Primeira versão completa, construída em 8 passos (ver `docs/ROADMAP.md`).

- Canvas infinito com terminais reais, notas, textos, desenhos, arquivos, grupos e binders.
- Cabos, CLI `orch`, Lead, Squads e ligações entre workspaces.
- Chat, Prompt Composer, Command Bar, Blueprints, Rotinas e workspace em `.orch`.
- Árvore de arquivos, editor, git (stage por linha, grafo, menu do branch) e Branch Rooms.
- Portal (navegador no canvas), contas por CLI com anéis de uso e Digest com LLM local.
- Configurações completas, atalhos remapeáveis, backup com snapshots e "Reportar problema".
- Instaladores para Windows, Linux e macOS via GitHub Actions.
