# Revisão: o ORCH parece profissional? (08/12/2026)

Revisão feita junto com a troca para a identidade v2 (Mono + logo Rastro). Olhei a interface no
navegador (tema escuro e claro), o código de design, o README, os ícones e o processo de release.

**Resumo:** depois desta rodada, a interface parece de produto: preto e branco, uma cor só, cantos
quase retos, logo própria e ícone próprio. O que ainda denuncia "projeto de estudante" está quase
todo **fora da interface**: instalador sem assinatura, README sem imagem e a primeira tela, que
mostra um monte de agentes "não achado".

## Feito nesta rodada

- **Tema Mono como padrão.** Fundo `#000`, superfícies `#0E0E0E`–`#222`, texto branco, apagado `#8F8F8F`.
  O magenta e o ciano saíram de todos os padrões (Hubs, workspaces, presets, papéis, tema de terminal).
- **Accent configurável** (Configurações → Geral → Cor de destaque): Branco (padrão), Vermelho, Azul,
  Rosa, Verde ou uma cor própria. Troca na hora. Cada preset tem uma variante para o tema claro
  ("Branco" vira tinta preta) e o texto em cima do accent escolhe preto ou branco pelo contraste.
- **Cantos:** escala de raio de 4–20 px para 2–8 px. Pílulas, chips, avatares e o interruptor
  ficaram retangulares.
- **Tipografia:** interface em Geist e rótulos/código em Geist Mono. O terminal continua em
  JetBrains Mono, que cobre mais símbolos.
- **Logo** Rastro no canto superior esquerdo, no lugar do texto "ORCH.". O ponto usa o accent.
- **Ícone do app** próprio em todas as plataformas (`src-tauri/icons/`) e favicon novo.
  Fonte: `docs/brand/logo-v2/rastro/icone-app.svg`.
- **Menu de contexto** não sai mais da tela: abre para o outro lado quando não cabe, encosta na borda
  se for preciso e ganha rolagem se for mais alto que a janela. Com o teclado, o item ativo fica
  sempre à vista.
- **README** reescrito, com a arquitetura (Rust/PTY, ORCH Bridge, CLI `orch`, stores, canvas,
  `~/.orch`, CI e releases).
- **Diffs e git** usam uma cor de "sucesso" fixa (verde), independente do accent. Assim um accent
  branco não apaga o verde das linhas adicionadas.

## O que ainda pesa contra (por prioridade)

### 1. Confiança na instalação (alto)
- **Instaladores sem assinatura de código.** O SmartScreen do Windows e o Gatekeeper do macOS
  assustam quem baixa. Para projeto open source existem opções gratuitas, como o SignPath Foundation
  no Windows. No macOS é preciso a conta Apple Developer (US$ 99/ano) para assinar e notarizar.
- **Os secrets do updater ainda não estão no GitHub** (`TAURI_SIGNING_PRIVATE_KEY` e a senha dela).
  Sem eles, a próxima release sai sem `latest.json` e o auto-update não acontece.

### 2. Primeira impressão (alto)
- **README sem imagem.** Um print ou um GIF curto do canvas no topo é o que mais pesa num repositório
  open source. Os 6 prints do Paper servem, mas precisam ser refeitos com o visual Mono.
- **Primeira tela poluída.** O workspace de exemplo abre dois terminais com a lista de agentes, e
  em quem não tem os CLIs aparecem cinco selos "não achado". Sugestão: mostrar primeiro os agentes
  instalados e juntar os outros numa linha "Instalar outros agentes…".

### 3. Acabamento visual (médio)
- **Barra de título nativa.** No Windows aparece a barra padrão acima da sidebar. Uma barra própria
  (ou `titleBarStyle: "Overlay"` no macOS) deixaria a janela mais inteira.
- **Wordmark "orch"** ainda não está em contornos (`docs/BRAND.md`). Ele é necessário para o site,
  o README e o material de divulgação.
- **Cores de papéis no tema claro.** O texto dos chips de papel usa a cor do papel. Laranja e verde
  sobre branco ficam abaixo de AA. Resolver com variantes escuras, como já é feito no accent.
- **Cores das páginas do Binder** ainda são da paleta antiga (ciano, rosa, âmbar…). Dá para
  trocar pela paleta Mono + accents.
- **Cores dos agentes** agora são todas cinza por padrão. É de propósito: o ícone e o nome já
  diferenciam, e quem quiser recolore. Vale observar no uso se isso atrapalha achar um agente no
  canvas cheio.

### 4. Repositório (médio)
- Faltam `SECURITY.md` (o app executa processos e abre uma porta local, então vale explicar o
  modelo de segurança da Bridge), `CODE_OF_CONDUCT.md` e templates de issue/PR em `.github/`.
- O lint tem um aviso antigo em `Settings.tsx` (`Shortcuts`: o `?? {}` recria o objeto a cada render).

### 5. Já está no nível profissional
- Zero telemetria, dados legíveis em `~/.orch`, gravação atômica, migrações versionadas.
- Atalhos centralizados e remapeáveis, i18n completo pt-BR/en, foco visível, navegação por teclado.
- CI nos três sistemas com lint, testes e clippy. Release automatizada com updater assinado.
- Canvas leve (um transform só) e terminais que sobrevivem à troca de workspace.

## Para testar
- Configurações → Geral → Cor de destaque: trocar entre os presets e uma cor própria, nos temas
  escuro e claro.
- Clicar com o botão direito em nós perto das quatro bordas e dos cantos da janela, e numa janela
  bem baixa (o menu deve rolar).
- Ícone do app: só aparece depois de um build (`pnpm tauri build`) ou num `pnpm tauri dev` novo.
- Dados antigos mantêm as cores que já tinham (magenta/ciano salvos em Hubs e nós). Só os padrões
  novos mudaram.
