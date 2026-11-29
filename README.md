# Planning Poker

Planning Poker em tempo real para estimar histórias em equipe. A pessoa facilitadora cria a sala e compartilha o link. Os participantes entram só com o nome e votam às cegas. Depois da revelação, a sala mostra a média e se houve consenso, e no fim a sessão gera um resumo com as estimativas.

Não há contas nem banco de dados. As salas ficam na memória do servidor e são descartadas depois de 12 horas sem atividade.

## Pré-requisitos

- Node.js 24 LTS (versão em `.nvmrc`) e npm 10 ou mais recente.
- Para os testes E2E, o Chromium do Playwright: `npx playwright install --with-deps chromium`.
- Portas livres: 3000 (servidor) e 5173 (Vite, só em desenvolvimento).

## Primeiros passos

```bash
npm ci
```

Em desenvolvimento, use dois terminais e abra `http://localhost:5173`:

```bash
npm run dev:server
npm run dev:web
```

Para rodar como em produção, abra `http://localhost:3000`:

```bash
npm run build
npm start
```

## Scripts

| Script                                    | O que faz                                                                                 |
| ----------------------------------------- | ----------------------------------------------------------------------------------------- |
| `npm run dev:server`                      | Servidor em modo watch, na porta 3000.                                                    |
| `npm run dev:web`                         | Vite na porta 5173, com proxy de `/socket.io` para a 3000.                                |
| `npm run build`                           | Compila o domínio e o servidor (`tsc -b`) e o front (`vite build`).                       |
| `npm start`                               | Servidor de produção: serve `apps/web/dist` e o Socket.IO na porta `PORT`.                |
| `npm run lint`                            | ESLint.                                                                                   |
| `npm run format` / `npm run format:check` | Prettier, para corrigir ou só conferir.                                                   |
| `npm run typecheck`                       | Checagem de tipos de todos os pacotes.                                                    |
| `npm test`                                | Vitest do domínio (`packages/domain`) e do servidor (`apps/server`).                      |
| `npm run test:e2e`                        | Playwright. Sobe o build de produção sozinho, na porta 3000 ou na indicada em `E2E_PORT`. |

## Variáveis de ambiente

| Variável                        | Padrão            | Uso                                                                    |
| ------------------------------- | ----------------- | ---------------------------------------------------------------------- |
| `PORT`                          | `3000`            | Porta HTTP do servidor.                                                |
| `ROOM_IDLE_TTL_MS`              | `43200000` (12 h) | Tempo sem atividade até a sala ser descartada.                         |
| `DISCONNECT_GRACE_MS`           | `120000` (2 min)  | Tempo que alguém desconectado continua na lista antes de sair da sala. |
| `ROOM_CREATE_PER_MINUTE_PER_IP` | `10`              | Salas criadas por minuto a partir do mesmo IP.                         |

Altere os dois tempos só em testes manuais. Por exemplo, com `DISCONNECT_GRACE_MS=10000`, dá para ver a transferência do facilitador sem esperar 2 minutos. O limite de criação só é elevado pela suíte E2E.

## Hospedagem

> [!IMPORTANT]
> **Rode uma única instância.** O estado das salas fica na memória do processo. Com duas ou mais instâncias, cada uma teria salas, votos e presença diferentes. O `GET /healthz` devolve um `instanceId` para conferir isso.

> [!WARNING]
> **Um reinício ou deploy apaga todas as salas.** Quem estiver numa sala, ao reconectar, vê "Esta sala não existe ou expirou." e pode criar outra. Publique fora do horário das cerimônias.

- O health check é `GET /healthz`, que responde `200` com `{"status":"ok","instanceId":"…"}`.
- A hospedagem precisa aceitar WebSocket e, de preferência, servir por HTTPS.
- Limites por instância: 500 salas ativas, 30 participantes e 50 histórias por sala. O pior caso de memória fica perto de 220 MB.

## Privacidade

Os logs são uma linha JSON por evento, com `ts`, `level`, `event` e `roomRef`. O `roomRef` são os 8 primeiros caracteres do SHA-256 do ID da sala, porque o ID em si dá acesso à sala. Os logs nunca registram nomes, votos, títulos de histórias nem tokens.

## Estrutura

```text
packages/domain   Regras da sala, sem dependência de rede (Vitest)
apps/server       Node.js com Socket.IO, que também serve o front
apps/web          React com Vite
e2e               Testes de ponta a ponta com Playwright e axe
specs/            Especificação, plano, contratos e tarefas
```

A especificação completa está em [`specs/001-planning-poker-mvp/`](specs/001-planning-poker-mvp/spec.md), e o roteiro de validação manual em [`quickstart.md`](specs/001-planning-poker-mvp/quickstart.md).
