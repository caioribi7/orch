# ORCH Link — protocolo remoto (rascunho v1)

O ORCH Link deixa um computador (ou o futuro ORCH Mobile) ver e controlar os Hubs de outro.
Este documento define o protocolo. **Status na 1.0:** especificado; a implementação (servidor
no app + ORCH Server headless) entra na 1.1. Até lá, nada do ORCH escuta fora de 127.0.0.1.

## Princípios
- Desligado por padrão. Ligar exige ação explícita em Configurações.
- Só TLS. O certificado é autoassinado e **fixado** (pinning) no pareamento; sem CA de terceiros.
- Nenhum servidor intermediário do ORCH: conexão direta (LAN, VPN, Tailscale…).

## Pareamento
1. O host gera um par de chaves Ed25519 e um certificado TLS (guardados em `~/.orch/link/`).
2. O host mostra um **QR** e um **código de 8 caracteres** com: endereço, porta, fingerprint
   SHA-256 do certificado e um segredo de uso único (válido por 5 min).
3. O cliente conecta por `wss://`, confere o fingerprint e envia `pair { secret, deviceName, pubkey }`.
4. O host pede confirmação ao usuário e devolve um **token de dispositivo** (aleatório, 256 bits),
   com papel `owner` (controle total) ou `guest` (só leitura + chat).

## Transporte
WebSocket sobre TLS. Mensagens JSON: `{ "id": n, "type": "...", ...payload }`. Respostas levam o
mesmo `id`. Eventos do host não têm `id`.

| Tipo | Papel mínimo | Descrição |
|---|---|---|
| `hello { token }` | — | autentica; resposta traz versão e papel |
| `hubs.list` | guest | hubs e workspaces |
| `canvas.get { ws }` | guest | documento do canvas (sem env nem caminhos absolutos) |
| `term.subscribe { node }` | guest | recebe `term.data` (saída) em tempo real |
| `term.input { node, data }` | owner | escreve no terminal |
| `orch.run { node, argv }` | owner | roda um comando do CLI `orch` como aquele nó |
| `clip.push { kind, bytes }` | owner | copiar/colar entre máquinas (até 2 GB, em partes de 1 MB) |
| `revoke { device }` | owner | revoga um dispositivo |

## ORCH Server
Binário headless para Linux com os mesmos tipos acima e os comandos
`orch-server pair | status | doctor | devices | revoke`. Usa o mesmo `orch-core`.

## Segurança
- Tokens guardados com hash (SHA-256) no host; revogação imediata.
- Limite de tentativas no pareamento; segredo de pareamento expira.
- `guest` nunca recebe `term.input`, `orch.run` nem arquivos.
