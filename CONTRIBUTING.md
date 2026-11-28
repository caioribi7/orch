# Contribuindo com o ORCH

Obrigado pelo interesse! Algumas regras para manter o projeto saudável:

1. **Abra uma issue antes** de mudanças grandes, para combinar a abordagem.
2. **Commits pequenos**, no estilo `tipo(área): descrição` (ex.: `fix(cabos): …`).
3. Antes do PR, rode:
   ```bash
   pnpm lint && pnpm typecheck && pnpm test
   cd src-tauri && cargo test -p orch-core
   ```
4. **Textos da UI** sempre em i18n (`src/locales/pt-BR.json` e `en.json`).
5. **Atalhos** só no registro central (`src/core/shortcuts.ts`).
6. **Acessibilidade**: foco visível, tudo acessível por teclado, contraste AA, `aria-label` em botões só com ícone.
7. **Privacidade**: nada de telemetria, nada de rede sem o usuário pedir. Dados só em `~/.orch/`.
8. **Identidade própria**: não copie assets, textos, ícones ou código de outros produtos.

## Estrutura
- `src/` — front-end React (canvas, terminais, notas, features)
- `src-tauri/` — app Tauri; `crates/orch-core` (lógica Rust testável) e `crates/orch-cli` (CLI `orch`)
- `docs/` — roadmap, especificação e plano de cada passo

## Release
Atualize a versão em `package.json`, `src-tauri/tauri.conf.json` e nos `Cargo.toml`, anote no
`CHANGELOG.md` e envie uma tag `vX.Y.Z`. O workflow `release.yml` gera os instaladores num rascunho
de release.
