---

description: "Lista de tarefas para implementar o Planning Poker em Tempo Real (MVP)"
---

# Tarefas: Planning Poker em Tempo Real (MVP)

**Entrada**: documentos de design em `specs/001-planning-poker-mvp/`

**Pré-requisitos**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md), [data-model.md](./data-model.md), [contracts/](./contracts/) e [quickstart.md](./quickstart.md)

**Testes**: são **obrigatórios** neste projeto. O Princípio II da constituição exige TDD para as regras de negócio e testes de integração ou E2E para os fluxos críticos. Em `packages/domain`, **toda tarefa de teste vem antes da tarefa de implementação correspondente**. O teste deve ser escrito, executado e **falhar** antes de a implementação começar.

**Organização**: as tarefas estão agrupadas por história de usuário, em ordem de prioridade (P1 → P2 → P3). Assim, cada história pode ser implementada, testada e entregue de forma independente.

## Formato: `[ID] [P?] [História] Descrição`

- **[P]**: pode rodar em paralelo (arquivos diferentes e nenhuma dependência de tarefa incompleta).
- **[USn]**: história de usuário a que a tarefa pertence (US1 a US6, conforme a [spec](./spec.md)).
- Toda descrição traz o caminho exato do arquivo.

## Convenções de caminho

Monorepo com npm workspaces, conforme o [plano](./plan.md#estrutura-do-projeto):
- `packages/domain/src/` e `packages/domain/test/`: regras puras (TDD).
- `apps/server/src/` e `apps/server/test/`: Node.js + Socket.IO (integração com `socket.io-client` real e `ManualClock`).
- `apps/web/src/`: Vite + React + GSAP.
- `e2e/`: Playwright na raiz (projetos `chromium` e `mobile-360`).

Identificadores, comentários técnicos e mensagens de commit ficam em inglês. Textos da interface ficam em pt-BR, em `apps/web/src/i18n/pt-BR.ts` (Princípio VII, FR-041).

---

## Fase 1: Setup (monorepo e CI)

**Objetivo**: monorepo inicializado, com qualidade automática e CI bloqueando o merge.

- [X] T001 Criar o `package.json` da raiz com `"private": true`, `"type": "module"`, `"engines": { "node": ">=24" }`, `"workspaces": ["packages/*", "apps/*"]` e os scripts `dev:server`, `dev:web`, `build` (`tsc -b && npm run build -w apps/web`), `start` (`node apps/server/dist/main.js`), `lint`, `format`, `format:check`, `typecheck`, `test` (`vitest run --passWithNoTests`, Vitest de domain e server) e `test:e2e` (`playwright test --pass-with-no-tests`), para que a CI não falhe por falta de testes enquanto só existe o esqueleto (as duas flags saem no T134), conforme a tabela de scripts do [quickstart](./quickstart.md#scripts-da-raiz-esperados); listar nas `devDependencies` da raiz `eslint`, `@eslint/js`, `typescript-eslint`, `eslint-plugin-react`, `eslint-plugin-react-hooks`, `eslint-plugin-jsx-a11y`, `eslint-config-prettier` e `prettier`, usados pelo T006 e pelo T007, em `package.json`
- [X] T002 Criar `tsconfig.base.json` com `strict: true`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `verbatimModuleSyntax`, `erasableSyntaxOnly`, `target`/`module` para Node 24 (R17), e criar `tsconfig.json` com project references para `packages/domain` e `apps/server`, na raiz
- [X] T003 [P] Criar o workspace `packages/domain` sem dependências de runtime: `packages/domain/package.json` (nome `@planning-poker/domain`, `exports` apontando para `src/index.ts` para o Vite e `dist/` para o servidor), `packages/domain/tsconfig.json` (`composite: true`) e `packages/domain/src/index.ts` vazio
- [X] T004 [P] Criar o workspace `apps/server` com `socket.io` 4.x e `sirv` como dependências e `tsx` como dependência de desenvolvimento: `apps/server/package.json` (script `dev` = `tsx watch src/main.ts`), `apps/server/tsconfig.json` (referência a `packages/domain`)
- [X] T005 [P] Criar o workspace `apps/web` com `react` 19, `react-dom`, `socket.io-client` 4.x, `gsap` 3.x e `@gsap/react`, mais `vite` e `@vitejs/plugin-react` como dependências de desenvolvimento: `apps/web/package.json`, `apps/web/tsconfig.json`, `apps/web/index.html` (`<html lang="pt-BR">`, `<meta name="viewport" content="width=device-width, initial-scale=1">`) e `apps/web/vite.config.ts` com proxy de `/socket.io` para `http://localhost:3000` com `ws: true`
- [X] T006 [P] Configurar o ESLint em flat config com `@eslint/js`, `typescript-eslint` (`strictTypeChecked`), `eslint-plugin-react`, `eslint-plugin-react-hooks`, `eslint-plugin-jsx-a11y` e `eslint-config-prettier`; proibir `any` explícito sem comentário de justificativa e proibir `dangerouslySetInnerHTML` via `no-restricted-syntax` (R9, R18); só em `apps/web/src/**/*.tsx`, ativar `react/jsx-no-literals` com `{ noStrings: true, ignoreProps: true, allowedStrings: ["?", "☕", "—"] }`, para que todo texto da interface venha de `apps/web/src/i18n/pt-BR.ts` (FR-041); os textos em props (`aria-label`, `title`, `placeholder`) também vêm de `pt-BR.ts`, o que é conferido na revisão, em `eslint.config.js`
- [X] T007 [P] Configurar o Prettier em `.prettierrc.json` e `.prettierignore` (ignorar `dist/`, `playwright-report/`, `test-results/`)
- [X] T008 [P] Criar `.gitignore` (`node_modules/`, `dist/`, `playwright-report/`, `test-results/`) e `.nvmrc` com `24`, na raiz
- [X] T009 [P] Configurar o Vitest com dois projetos (`packages/domain` e `apps/server`) em `vitest.config.ts` na raiz, de modo que `npm test -- latency` filtre por nome de arquivo e a suíte vazia passe com `--passWithNoTests`
- [X] T010 Configurar o Playwright com os projetos `chromium` (Desktop Chrome) e `mobile-360` (Chromium com viewport 360×800, `isMobile`, `hasTouch`) e `webServer` = `npm start` na porta 3000 com `reuseExistingServer: !process.env.CI` e `env: { ROOM_CREATE_PER_MINUTE_PER_IP: "10000" }`, porque a suíte E2E cria dezenas de salas a partir de `127.0.0.1` em menos de um minuto (esse valor alto vale só para testes; em produção o padrão continua 10), em `playwright.config.ts` (depende de T001)
- [X] T011 Criar o workflow de CI em `ubuntu-latest` com Node 24 LTS: `npm ci` → `npm run format:check` → `npm run lint` → `npm run typecheck` → `npm test` → `npm run build` → `npx playwright install --with-deps chromium` → `npm run test:e2e`, publicando `playwright-report/` como artefato quando o job falhar e disparando em `pull_request` e `push` para `main` (R18), em `.github/workflows/ci.yml` (depende de T001–T010)
- [X] T012 Rodar `npm install`, gerar o `package-lock.json` e confirmar que `npm run format:check`, `npm run lint`, `npm run typecheck`, `npm test` e `npm run build && npm run test:e2e` passam com o esqueleto vazio, na raiz

**Checkpoint**: o monorepo instala, o lint e o typecheck passam, e a CI está pronta para bloquear o merge.

---

## Fase 2: Fundação (pré-requisitos bloqueantes)

**Objetivo**: primitivas de domínio, esqueleto do servidor, do cliente e das fixtures de teste, que todas as histórias usam.

**⚠️ CRÍTICO**: nenhuma história pode começar antes do fim desta fase.

### Domínio: primitivas (teste antes da implementação)

- [X] T013 Copiar `specs/001-planning-poker-mvp/contracts/socket-events.ts` sem alterações de tipo para `packages/domain/src/protocol.ts` (só tipos, sem código de runtime) e reexportá-lo em `packages/domain/src/index.ts`
- [X] T014 [P] Escrever os testes do baralho, que devem falhar: `DECK` é exatamente `[0, 1, 2, 3, 5, 8, 13, 21, "?", "☕"]` (FR-011); `isCard` aceita só esses dez valores e rejeita `4`, `"5"`, `null`, `undefined` e objetos; `isNumericCard` é verdadeiro só para `0 | 1 | 2 | 3 | 5 | 8 | 13 | 21`, em `packages/domain/test/cards.test.ts`
- [X] T015 [P] Escrever os testes de validação, que devem falhar (R9): `validateDisplayName` apara espaços nas pontas e aceita "de 1 a 30 caracteres depois de aparar os espaços", contando pontos de código Unicode (30 emojis passam, 31 não), e rejeita vazio e só espaços com `INVALID_NAME`; `namesEqual` compara com `toLocaleLowerCase("pt-BR")` ("Ana" = "ANA"); `validateStoryInput` exige título "obrigatório, de 1 a 200 caracteres" (`INVALID_STORY`), descrição "até 2.000 caracteres" (`INVALID_STORY`) e link "URL absoluta `http:`/`https:` de até 2.000 caracteres; caso contrário, `INVALID_LINK`" (casos: `javascript:alert(1)`, `data:text/html,x`, `ftp://x`, `example.com` sem esquema, link com 2.001 caracteres → `INVALID_LINK`; `https://exemplo.com/a` → aceito); descrição e link vazios viram `null`, em `packages/domain/test/validation.test.ts`
- [X] T016 [P] Implementar `DECK`, `isCard` e `isNumericCard` até T014 passar, em `packages/domain/src/cards.ts` (depende de T014)
- [X] T017 [P] Implementar `validateDisplayName`, `namesEqual` e `validateStoryInput` até T015 passar, em `packages/domain/src/validation.ts` (depende de T015)
- [X] T018 Escrever os testes da fábrica de sala, que devem falhar: `createRoom({ roomId, participantId, token, displayName, now })` cria sala com `session: "active"`, `facilitatorId` igual ao criador, criador com `joinSeq: 1`, `connectionCount: 1`, `disconnectedAt: null`, `nextJoinSeq: 2`, `stories: []`, `currentStoryId: null`, `round: null`, `version: 1`, `createdAt = lastActivityAt = now`, e devolve `INVALID_NAME` para nome inválido, em `packages/domain/test/room.test.ts`
- [X] T019 Implementar os tipos `Room`, `Participant`, `FormerMember`, `Story`, `Round`, `RevealedRound`, `DomainError` e `DomainResult` (`{ room, events } | DomainError`) exatamente com os campos e invariantes de [data-model.md](./data-model.md), e a fábrica `createRoom`, até T018 passar, em `packages/domain/src/room.ts` (depende de T016, T017, T018)
- [X] T020 Escrever os testes das guardas de `applyCommand`, que devem falhar: (a) cada comando de facilitador (`story:add`, `story:update`, `story:remove`, `round:reveal`, `round:reset`, `story:finalize`, `story:skip`, `session:end`) enviado por quem não é o facilitador → `NOT_FACILITATOR`; (b) os mesmos comandos com o **papel vago** (`facilitatorId === null`) → `NOT_FACILITATOR` para qualquer ator, inclusive o facilitador original (FR-014, FR-032a); (c) com `session === "ended"`, todo comando de escrita (`story:*`, `vote:*`, `round:*`, `session:end`), enviado por qualquer ator inclusive o facilitador → `SESSION_ENDED` (FR-028a), com `SESSION_ENDED` tendo precedência sobre `NOT_FACILITATOR`; (d) todo comando recusado devolve o erro e deixa `version` e `lastActivityAt` inalterados; (e) o helper puro `commit(room, now)`, por onde passa todo comando aceito, devolve a sala com `version + 1` e `lastActivityAt = now`, sem alterar o resto. Os testes de cada comando aceito nas histórias (T042, T043, T068, T082, T083, T097) também conferem `version + 1` e `lastActivityAt = now`. Arquivo: `packages/domain/test/commands.test.ts` (depende de T019)
- [X] T021 Criar o esqueleto de `applyCommand(room, actorId, command, now)` com o tipo `Command` (união discriminada de todos os comandos da tabela [Comandos do domínio](./data-model.md#comandos-do-domínio)), as guardas de `SESSION_ENDED` e `NOT_FACILITATOR` (inclusive com o papel vago) e o helper `commit(room, now)`, que incrementa `version` e atualiza `lastActivityAt` em todo comando aceito, até T020 passar; os ramos dos comandos ficam para as histórias, em `packages/domain/src/commands.ts` (depende de T019, T020)

### Servidor: infraestrutura

- [X] T022 [P] Definir os limites e tempos de R15 e R6 (`MAX_PARTICIPANTS = 30`, `MAX_ROOMS = 500`, `MAX_STORIES = 50`, `ROOM_CREATE_PER_MINUTE_PER_IP = 10`, `SOCKET_RATE = 20` eventos/s com pico `40`, `MAX_PAYLOAD_BYTES = 16_384`, `DISCONNECT_GRACE_MS = 120_000`, `ROOM_IDLE_TTL_MS = 43_200_000`, `SWEEP_INTERVAL_MS = 1_000`), lendo `PORT`, `DISCONNECT_GRACE_MS`, `ROOM_IDLE_TTL_MS` e `ROOM_CREATE_PER_MINUTE_PER_IP` do ambiente (o último existe para a suíte E2E, ver T010), em `apps/server/src/config.ts`
- [X] T023 [P] Criar as interfaces `Clock { now(): number }` e `Scheduler { every(ms, fn): Cancel }` e as implementações `SystemClock` e `IntervalScheduler`, em `apps/server/src/clock.ts`
- [X] T024 [P] Criar a interface `IdGenerator` com `roomId()` = `randomBytes(16).toString("base64url")` (22 caracteres, 128 bits), `token()` = `randomBytes(32).toString("base64url")` (43 caracteres, 256 bits) e `uuid()` = `randomUUID()`, usando `node:crypto` (R4), em `apps/server/src/ids.ts`
- [X] T025 [P] Criar o logger JSON por linha com `ts`, `level`, `event` e `roomRef` (8 primeiros hex do SHA-256 do ID da sala), que aceita só contagens numéricas como campos extras e nunca recebe nomes, votos, títulos nem tokens (R16), em `apps/server/src/logger.ts`
- [X] T026 [P] Escrever o teste do balde de tokens com relógio injetado, que deve falhar: 40 eventos seguidos passam, o 41º é recusado, e após 1 s repõem-se 20; o limite de criação por IP recusa a 11ª sala no mesmo minuto, em `apps/server/test/rate-limit.test.ts`
- [X] T027 Implementar `createTokenBucket` por socket e o limitador de criação por IP até T026 passar, em `apps/server/src/rate-limit.ts` (depende de T022, T026)
- [X] T028 [P] Implementar o servidor estático com `sirv` sobre `apps/web/dist` com fallback de SPA para `index.html`, `GET /healthz` respondendo `200` com `{ status: "ok", instanceId }`, e os cabeçalhos `Content-Security-Policy: default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'`, `Referrer-Policy: no-referrer` e `X-Content-Type-Options: nosniff` em todas as respostas (R14), em `apps/server/src/static.ts`
- [X] T029 Criar o `RoomRegistry` com `Map<RoomId, Room>`, o índice local `roomId → Set<Socket>` e o recuo de criação com `SERVER_BUSY` ao atingir `MAX_ROOMS`, sem varredor ainda, em `apps/server/src/room-registry.ts` (depende de T019, T022)
- [X] T030 Criar `createApp({ clock, scheduler, ids, logger, config })`, que monta o `http.Server`, anexa `new Server<ClientToServerEvents, ServerToClientEvents, never, SocketData>(httpServer, { maxHttpBufferSize: 16_384, serveClient: false, pingInterval: 10_000, pingTimeout: 5_000 })` (heartbeat que detecta uma queda silenciosa em ≤ 15 s, em vez dos 45 s do padrão; R3), aplica o balde de tokens a todo evento (`RATE_LIMITED`), responde `NOT_JOINED` a comandos antes do `room:join` (exceto `room:create` e `room:peek`) e devolve `{ httpServer, io, registry, close() }`; o broadcast entra na US1, junto com o `toRoomView`, em `apps/server/src/app.ts` (depende de T023–T029)
- [X] T031 Criar o ponto de entrada que lê o ambiente, monta `SystemClock`, `IntervalScheduler`, `IdGenerator` e logger reais e escuta em `PORT` (padrão 3000), em `apps/server/src/main.ts` (depende de T030)
- [X] T032 [P] Criar o suporte de testes do servidor: `ManualClock` (implementa `Clock` e `Scheduler`; `advance(ms)` dispara os agendamentos vencidos de forma síncrona), `startTestServer()` (porta efêmera, `ManualClock`, IDs reais) e helpers `connectClient()`, `emitAck()` e `waitForState(client, predicate)` com `socket.io-client`, em `apps/server/test/support/`

### Web: esqueleto

- [X] T033 [P] Criar os textos da interface em pt-BR e o mapa `ErrorCode → mensagem` (todos os 22 códigos de `ErrorCode`), mais os modelos de anúncio da tabela [Mapeamento de eventos para anúncios](./contracts/socket-events.md#mapeamento-de-eventos-para-anúncios-pt-br) e o formatador de média com `Intl.NumberFormat("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })` e "—" para `null` (R8), em `apps/web/src/i18n/pt-BR.ts`
- [X] T034 [P] Criar os tokens de cor com razão de contraste ≥ 4,5:1 para texto e ≥ 3:1 para componentes e foco, o estilo de foco visível global e a base mobile first (sem rolagem horizontal a partir de 360 px), em `apps/web/src/styles/tokens.css` e `apps/web/src/styles/global.css`
- [X] T035 [P] Criar o socket tipado `Socket<ServerToClientEvents, ClientToServerEvents>` com `io({ autoConnect: true, reconnectionDelayMax: 2000 })` (para caber no SC-006: restauração em até 5 s depois que a rede volta) e o helper `request(event, payload)` = `socket.timeout(5000).emitWithAck(...)`, em `apps/web/src/realtime/socket.ts`
- [X] T036 [P] Criar o store por sala `createRoomStore(socket)`, consumido com `useSyncExternalStore`, que guarda o último `RoomView` e **descarta qualquer `room:state` com `version` menor ou igual à última aplicada**, o estado da conexão e a fila de anúncios, em `apps/web/src/realtime/room-store.ts`
- [X] T037 [P] Criar o `LiveAnnouncer` com região `role="status"` `aria-live="polite"` que lê a fila de anúncios do store, em `apps/web/src/components/LiveAnnouncer.tsx`
- [X] T038 [P] Criar os helpers de movimento com `gsap.matchMedia()` e as condições `(prefers-reduced-motion: no-preference)` e `(prefers-reduced-motion: reduce)` (só opacidade, até 150 ms), para uso dentro de `useGSAP` (R12), em `apps/web/src/animation/motion.ts`
- [X] T039 Criar `main.tsx` e `App.tsx` com o hook `useRoute()` (`"/"` ou `"/r/:roomId"`, via `location.pathname` e `history.pushState`, sem biblioteca de roteamento) e as páginas vazias `HomePage` e `RoomPage`, em `apps/web/src/main.tsx`, `apps/web/src/App.tsx`, `apps/web/src/pages/HomePage.tsx` e `apps/web/src/pages/RoomPage.tsx` (depende de T033–T038)

### E2E: fixtures

- [X] T040 [P] Criar as fixtures de múltiplos contextos (`createParticipant(browser, name)` com contexto próprio, `createRoomAs(page, name)` que devolve a URL da sala) e o helper `expectNoA11yViolations(page, label)` com `@axe-core/playwright` e as tags `wcag2a`, `wcag2aa`, `wcag21aa` e `wcag22aa`, que falha com qualquer violação (SC-008), em `e2e/support/fixtures.ts` e `e2e/support/axe.ts`

**Checkpoint**: domínio básico testado, servidor sobe com `/healthz` e o cliente renderiza as duas rotas vazias. As histórias podem começar.

---

## Fase 3: História de Usuário 1 - Criar sala, entrar e votar às cegas (Prioridade: P1) 🎯 MVP

**Objetivo**: o facilitador cria a sala e copia o link, os participantes entram só com o nome, o facilitador cadastra a história atual e todos votam às cegas, vendo apenas quem já votou.

**Teste independente**: criar uma sala, abrir o link em dois contextos, entrar com nomes diferentes, cadastrar uma história e votar; cada pessoa vê os presentes e o indicador "já votou" dos demais, e nenhum frame do WebSocket traz o valor de um voto alheio (quickstart V1).

### Testes de domínio da US1 (escrever primeiro; devem FALHAR) ⚠️

- [X] T041 [P] [US1] Escrever os testes de entrada, que devem falhar: `join` com nome válido e livre cria participante com o próximo `joinSeq`, `connectionCount: 1` e emite `participantJoined` com `participantId` e `displayName`; `NAME_TAKEN` para nome igual a outro da lista sem diferenciar maiúsculas e minúsculas, inclusive de participante desconectado dentro da tolerância (FR-004); `INVALID_NAME` para vazio, só espaços e mais de 30 caracteres; `ROOM_FULL` com 30 pessoas na lista (FR-007); `SESSION_ENDED` com a sessão encerrada (o servidor converte esse erro em visão somente leitura, ver US4); `connect`/`disconnect` incrementam e decrementam `connectionCount` e preenchem `disconnectedAt` quando chega a 0, em `packages/domain/test/presence.test.ts`
- [X] T042 [P] [US1] Escrever os testes de cadastro da história atual, que devem falhar: `story:add` por não facilitador → `NOT_FACILITATOR`; título vazio ou com 201 caracteres → `INVALID_STORY`; link `javascript:alert(1)` → `INVALID_LINK`; com 50 histórias → `STORY_LIMIT`; sem história atual, a recém-cadastrada vira `status: "current"`, `currentStoryId` aponta para ela e nasce `round = { number: 1, status: "voting", votes: vazio, revealed: null }`, emitindo `storyStarted`; com história atual, a nova fica `pending`; todo cadastro aceito devolve `version + 1` e `lastActivityAt = now`, em `packages/domain/test/stories.test.ts`
- [X] T043 [P] [US1] Escrever os testes de voto, que devem falhar: `vote:cast` e `vote:retract` sem história atual → `NO_CURRENT_STORY`; carta fora do baralho → `INVALID_CARD`; voto válido grava em `round.votes` do ator; o **facilitador também vota**, como qualquer participante (FR-006); votar de novo substitui (no máximo um voto por participante, FR-012); `vote:retract` remove; quem entra durante `voting` pode votar; todo voto aceito devolve `version + 1` e `lastActivityAt = now`; nenhum evento devolvido contém o valor da carta, em `packages/domain/test/votes.test.ts`
- [X] T044 [P] [US1] Escrever os testes de visão filtrada, que devem falhar (FR-013, SC-004): tabela de cenários em que, para **cada** participante `x` e em qualquer estado `voting`, `toRoomView(room, x)` não tem votos revelados, `round` é `{ status: "voting", number, votedCount }`, cada `ParticipantView` só tem `hasVoted`, e o único campo de voto presente é `me.vote`, igual ao voto de `x` (verificação estrutural campo a campo, sem buscar texto no JSON); `token`, `formerMembers`, `connectionCount` e `lastActivityAt` nunca aparecem; `participants` em ordem de `joinSeq`; `stories` traz só as chaves `{ id, title, status, finalEstimate }`; `currentStory` traz `{ id, title, description, link }` da história atual ou `null`; com `viewerId === null`, `me` é `null`, em `packages/domain/test/view.test.ts`

### Implementação de domínio da US1

- [X] T045 [US1] Implementar `join`, `connect` e `disconnect` (sem reentrada de ex-participantes, que fica na US5) até T041 passar, em `packages/domain/src/presence.ts` (depende de T041)
- [X] T046 [US1] Implementar o ramo `story:add` de `applyCommand`, incluindo a promoção a história atual com nova rodada, até T042 passar, em `packages/domain/src/commands.ts` (depende de T042)
- [X] T047 [US1] Implementar os ramos `vote:cast` e `vote:retract` de `applyCommand` até T043 passar, em `packages/domain/src/commands.ts` (depende de T043, T046)
- [X] T048 [US1] Implementar `toRoomView(room, viewerId)` para o estado `voting` e a lista enxuta de histórias, com `summary` vazio provisório (`{ items: [], total: 0 }`), até T044 passar, em `packages/domain/src/view.ts` (depende de T044, T045, T047, porque os cenários de T044 têm história atual e votos)
- [X] T049 [US1] Exportar `createRoom`, `applyCommand`, `join`, `connect`, `disconnect`, `toRoomView`, `DECK`, `isCard`, `isNumericCard` e os validadores em `packages/domain/src/index.ts` (depende de T045–T048)
- [X] T050 [US1] Implementar o `broadcast(roomId, events)` que envia, nesta ordem, `room:state` com `toRoomView(room, socket.data.participantId)` para **cada** socket da sala e depois os `room:event`, e ligá-lo ao `createApp`, em `apps/server/src/broadcast.ts` e `apps/server/src/app.ts` (depende de T030, T049)

### Testes de integração do servidor da US1 (escrever antes dos handlers) ⚠️

- [X] T051 [P] [US1] Escrever o teste de integração de criar e entrar, que deve falhar: `room:create` devolve `roomId` com 22 caracteres base64url, `token` com 43 e `view` com o criador como facilitador; `room:peek` devolve `open`, `full` (sala com 30) e `not_found`; `room:join` sem `token` e sem `displayName` → `NAME_REQUIRED`; com nome livre → `token` novo, e os demais clientes recebem `room:state` com o novo participante seguido de `room:event` `participantJoined`; nome duplicado → `NAME_TAKEN`; 31º → `ROOM_FULL`; comando antes do `join` → `NOT_JOINED`; payload malformado → `INVALID_PAYLOAD`, em `apps/server/test/create-join.test.ts`
- [X] T052 [P] [US1] Escrever o teste de sigilo do voto com 3 clientes reais, que deve falhar: depois de `vote:cast`, nenhum `room:state` nem `room:event` recebido por outro cliente tem valor de voto alheio (checagem estrutural de `participants[].hasVoted`, `round` e `me.vote`); o próprio votante recebe `me.vote`; `vote:retract` volta `hasVoted` a `false` para todos, em `apps/server/test/vote-secrecy.test.ts`

### Implementação do servidor da US1

- [X] T053 [US1] Implementar os handlers `room:create` (limite por IP e `SERVER_BUSY`), `room:peek`, `room:join` (sem `token` ou com `token` de alguém da lista), `story:add`, `vote:cast` e `vote:retract`, com validação de forma de cada payload (`INVALID_PAYLOAD`), entrada na sala Socket.IO `room:<roomId>`, `socket.data.participantId`, ack antes do broadcast e log sem dados pessoais, até T051 e T052 passarem, em `apps/server/src/socket-handlers.ts` (depende de T050, T051, T052)
- [X] T054 [US1] Registrar os handlers no `createApp` e tratar o evento `disconnect` do socket chamando `disconnect` do domínio e fazendo broadcast, em `apps/server/src/app.ts` (depende de T053)

### Implementação web da US1

- [X] T055 [P] [US1] Implementar a identidade: `getToken(roomId)`, `saveToken(roomId, token)` e `clearToken(roomId)` na chave `planning-poker:token:<roomId>` do `localStorage`, guardando só o token (R5), em `apps/web/src/realtime/identity.ts`
- [X] T056 [P] [US1] Implementar a página inicial com formulário de nome (`<label>` visível, validação com `validateDisplayName` antes de enviar e erro ligado ao campo por `aria-describedby`), `room:create`, gravação do token e navegação para `/r/<roomId>`, em `apps/web/src/pages/HomePage.tsx` e `apps/web/src/pages/HomePage.module.css`
- [X] T057 [US1] Implementar a sala: **com token salvo**, chamar `room:join` direto, sem `room:peek`, para que quem já está na lista de uma sala com 30 pessoas consiga voltar (US5, cenário 8), e tratar `ROOM_NOT_FOUND` como sala inexistente; **sem token**, chamar `room:peek` → mensagem de "sala não existe ou expirou" com botão "Criar nova sala" (`not_found`), "sala cheia" (`full`) ou formulário de nome (`open`); tratar `NAME_REQUIRED`, `NAME_TAKEN` e `ROOM_FULL` com as mensagens de `pt-BR.ts`; botão "Copiar link" com `navigator.clipboard.writeText` e anúncio "Link copiado.", em `apps/web/src/pages/RoomPage.tsx` e `apps/web/src/pages/RoomPage.module.css` (depende de T055)
- [X] T058 [P] [US1] Implementar a lista de presentes em `<ul>`, em ordem de entrada, indicando facilitador, "desconectado" e "já votou" em texto (não só por cor), com animação de entrada (fade e deslocamento curto até 250 ms) via `useGSAP` + `motion.ts`, em `apps/web/src/components/ParticipantList.tsx` e `apps/web/src/components/ParticipantList.module.css`
- [X] T059 [P] [US1] Implementar o formulário de história com título (obrigatório, até 200 caracteres), descrição (até 2.000) e link (http/https, até 2.000), validando com `validateStoryInput` e mostrando `INVALID_STORY`, `INVALID_LINK` e `STORY_LIMIT`, em `apps/web/src/components/StoryForm.tsx` e `apps/web/src/components/StoryForm.module.css`
- [X] T060 [P] [US1] Implementar o painel da história atual com título e descrição como texto puro e link com `target="_blank" rel="noopener noreferrer"`, em `apps/web/src/components/StoryPanel.tsx` e `apps/web/src/components/StoryPanel.module.css`
- [X] T061 [P] [US1] Implementar o baralho como `<fieldset>` com `<legend>` e `<input type="radio">` nativos visualmente escondidos com `<label>` estilizado, nomes acessíveis "Carta 5", "Carta ? (não sei)" e "Carta ☕ (pausa)", botão separado "Retirar voto", seleção vinda de `me.vote`, área de toque mínima de 44×44 px e grade de 5 colunas abaixo de 480 px (R19), em `apps/web/src/components/Deck.tsx` e `apps/web/src/components/Deck.module.css`
- [X] T062 [US1] Compor a sala com `ParticipantList`, `StoryPanel`, `StoryForm` (só para o facilitador), `Deck` e `LiveAnnouncer`, e mapear `participantJoined`, `participantLeft` e `storyStarted` para os anúncios de `pt-BR.ts`, montando o texto a partir do `room:state` já aplicado, em `apps/web/src/pages/RoomPage.tsx` (depende de T057–T061)

### E2E, acessibilidade e latência da US1

- [X] T063 [P] [US1] Escrever o E2E dos fluxos críticos "criar sala", "entrar na sala" e "votar": A cria a sala como "Ana" e copia o link; B entra como "Beto" sem login; as duas páginas mostram os dois nomes; A cadastra "Login com e-mail", que aparece como atual nas duas; Ana (facilitadora) vota 3 e B vê Ana como "já votou" (FR-006); B escolhe 5, troca para 8 e retira o voto, e A acompanha o "já votou" sem valor; nome duplicado mostra erro; link inválido mostra "sala não existe ou expirou"; para o sigilo (SC-004), capturar em A **os dois transportes do Socket.IO** antes da revelação: os frames recebidos via `page.on("websocket")` e os corpos das respostas de long-polling via `page.on("response")` para URLs com `/socket.io/` e `transport=polling`; decodificar os pacotes `room:state` e `room:event` e verificar, de forma estrutural, que nenhum traz o voto de B, em `e2e/voting.spec.ts`
- [X] T064 [P] [US1] Escrever as verificações axe da US1 com `expectNoA11yViolations` na página inicial, no formulário de nome, na sala com história atual e votos ocultos, na mensagem de sala inexistente e na de sala cheia, nos projetos `chromium` e `mobile-360`, em `e2e/a11y.spec.ts`
- [X] T065 [P] [US1] Escrever a medição de latência do servidor, cenário **típico** (R10, SC-003, SC-007): sala com poucas histórias curtas; aquecimento de 5 ações descartadas; as ações são **sequenciais**: a próxima só é enviada depois que o `room:state` da anterior chegou a todos os clientes, o que mantém cada socket abaixo de 20 eventos/s e evita `RATE_LIMITED`; para cada ação, mede com `performance.now()` o tempo entre o `emit` e a chegada do `room:state` com a `version` correspondente em **todos** os demais clientes da sala. Amostras: (a) **votar**: com 30 clientes, um deles executa 100 ações alternando `vote:cast` e `vote:retract`; (b) **entrar**: numa sala que começa com 10 clientes, 20 entradas sequenciais de clientes novos com `room:join` até a sala chegar a 30, sem remoção e sem depender do varredor (que só existe na US5); cada entrada é medida até todos os clientes já presentes receberem o `room:state`. Imprime p50, p95 e máximo por ação e falha se algum p95 for ≥ 300 ms. As ações revelar, reiniciar e avançar entram no T089, em `apps/server/test/latency.test.ts`
- [X] T066 [P] [US1] Escrever a medição de latência no navegador (R10, SC-003): dois contextos A e B na mesma sala, projeto `chromium`; `page.addInitScript` instala em B um `MutationObserver` que grava `performance.timeOrigin + performance.now()` quando o indicador "já votou" de A muda, e em A grava o mesmo carimbo no `pointerdown` da carta; 5 iterações de aquecimento descartadas e 50 medidas alternando votar e retirar; calcula o p95, publica p50, p95 e máximo com `test.info().annotations` e falha se o p95 for ≥ 300 ms, em `e2e/latency.spec.ts`

**Checkpoint**: a US1 funciona sozinha: criar, entrar e votar às cegas, com sigilo verificado no domínio, no servidor e no navegador, axe sem violações e latência típica medida.

---

## Fase 4: História de Usuário 2 - Revelar votos e ver o resultado (Prioridade: P1)

**Objetivo**: o facilitador revela, e todos veem ao mesmo tempo as cartas virando, a média, a distribuição e o consenso calculados no servidor.

**Teste independente**: com votos registrados, o facilitador revela e todos os contextos mostram os mesmos valores, média, distribuição e consenso (quickstart V2).

### Testes de domínio da US2 (escrever primeiro; devem FALHAR) ⚠️

- [X] T067 [P] [US2] Escrever os testes de `computeRoundResult(cards)`, que devem falhar, com a tabela literal de [data-model.md](./data-model.md#revealedround-e-roundresult-resultado-da-rodada): `3, 5, 5, ?` → média 4,333…, distribuição `3:1, 5:2, ?:1`, sem consenso, sugestão 5; `8, 8, 8, ☕` → média 8, `8:3, ☕:1`, consenso 8, sugestão 8; `5, 8` → 6,5, sem consenso, sugestão 8 (empate → maior); `5, ?, ?` → 5, `5:1, ?:2`, sem consenso (só 1 numérico), sugestão 5; `?, ☕` → média `null`, `?:1, ☕:1`, sem consenso, sugestão `null`; `3, 5` → 4, sem consenso, sugestão 5 (empate → maior); `0, 0` → 0, `0:2`, consenso 0, sugestão 0; mais: a distribuição segue a ordem do baralho e só traz `count > 0`; a sugestão usa aritmética inteira `|c × n − soma|` (FR-018 a FR-020, FR-023), em `packages/domain/test/round-result.test.ts`
- [X] T068 [P] [US2] Escrever os testes de revelação, que devem falhar: `round:reveal` por não facilitador → `NOT_FACILITATOR`; sem história atual → `NO_CURRENT_STORY`; sem votos → `NO_VOTES` (FR-015); revelada de novo → `ROUND_REVEALED`; revelar grava `revealed = { votes, result, revealedAt: now }` com `displayName` copiado de cada votante e `result = computeRoundResult(...)`, e emite `votesRevealed` com `roundNumber` e `consensus`, sem os votos; depois de revelada, `vote:cast` e `vote:retract` → `ROUND_REVEALED` (FR-016); quem entra durante `revealed` não pode votar na rodada; a revelação aceita devolve `version + 1` e `lastActivityAt = now`, em `packages/domain/test/reveal.test.ts`
- [X] T069 [P] [US2] Acrescentar aos testes de visão os cenários `revealed`, que devem falhar: `round` vira `{ status: "revealed", number, votes: RevealedVoteView[], result }`, idêntico para todos os destinatários (FR-021); `hasVoted` é `false` e `me.vote` é `null` quando revelada, em `packages/domain/test/view.test.ts`

### Implementação de domínio da US2

- [X] T070 [US2] Implementar `computeRoundResult` até T067 passar, em `packages/domain/src/round-result.ts` (depende de T067)
- [X] T071 [US2] Implementar o ramo `round:reveal` de `applyCommand` e a recusa de votos em rodada revelada até T068 passar, em `packages/domain/src/commands.ts` (depende de T068, T070)
- [X] T072 [US2] Estender `toRoomView` para o estado `revealed` até T069 passar e exportar `computeRoundResult` em `packages/domain/src/index.ts`, em `packages/domain/src/view.ts` (depende de T069, T071)

### Testes e implementação do servidor da US2

- [X] T073 [US2] Escrever o teste de integração da revelação com 4 clientes votando 3, 5, 5 e ?, que deve falhar: o facilitador revela e todos recebem o mesmo `round.votes` e o mesmo `result` (média 4,333…, distribuição `3:1, 5:2, ?:1`, sem consenso); cada cliente recebe `room:state` antes de `room:event` `votesRevealed`; não facilitador recebe `NOT_FACILITATOR`; um `vote:cast` enviado no mesmo tique da revelação produz um único resultado igual para todos, em `apps/server/test/reveal-flow.test.ts`
- [X] T074 [US2] Implementar o handler `round:reveal` até T073 passar, em `apps/server/src/socket-handlers.ts` (depende de T072, T073)

### Implementação web da US2

- [X] T075 [P] [US2] Implementar os controles do facilitador com o botão "Revelar votos" desabilitado (com `aria-disabled` e explicação textual) enquanto `votedCount === 0` (FR-015), em `apps/web/src/components/FacilitatorControls.tsx` e `apps/web/src/components/FacilitatorControls.module.css`
- [X] T076 [P] [US2] Implementar as cartas reveladas com nome e carta de cada votante já no DOM, e a animação de virar (`rotationY` de 180° a 0°, `stagger` curto, até 600 ms no total) via `useGSAP` com `revertOnUpdate`, dependência na `round.number` revelada, e `gsap.matchMedia()` de `motion.ts` (só opacidade com movimento reduzido), sem atrasar a exibição do estado (R12, FR-017, FR-038), em `apps/web/src/components/RevealedCards.tsx` e `apps/web/src/components/RevealedCards.module.css`
- [X] T077 [P] [US2] Implementar o resultado com a média formatada em pt-BR ("4,3", ou "—" sem votos numéricos), a distribuição em lista ou tabela acessível e "Consenso em {valor}" ou "Sem consenso", com destaque de consenso único (escala 1 → 1,05 → 1, até 400 ms) via `useGSAP`, em `apps/web/src/components/RoundResult.tsx` e `apps/web/src/components/RoundResult.module.css`
- [X] T078 [US2] Integrar a revelação à sala: desabilitar o `Deck` quando `round.status === "revealed"`, mostrar `RevealedCards` e `RoundResult`, e anunciar `votesRevealed` como "Votos revelados. Média {média}. Consenso em {valor}." ou "…Sem consenso.", lendo média e consenso do `room:state` já aplicado, sem mover o foco (R19), em `apps/web/src/pages/RoomPage.tsx` e `apps/web/src/components/Deck.tsx` (depende de T075–T077)

### E2E, acessibilidade e latência da US2

- [X] T079 [P] [US2] Escrever o E2E do fluxo crítico "revelar votos" com 4 contextos: "Revelar" desabilitado antes do primeiro voto; votos 3, 5, 5 e ? → todas as páginas mostram média "4,3", distribuição 3→1, 5→2, ?→1 e "Sem consenso"; as cartas ficam desabilitadas depois da revelação; numa sala nova, votos 8, 8, 8 e ☕ → "Consenso em 8"; votos 5, ?, ? → média "5,0" e "Sem consenso"; só ? e ☕ → média "—", em `e2e/reveal.spec.ts`
- [X] T080 [US2] Acrescentar às verificações axe a sala com votos revelados, sem consenso e com consenso, nos projetos `chromium` e `mobile-360`, esperando o fim da animação antes da análise, em `e2e/a11y.spec.ts` (depende de T064)
- [X] T081 [P] [US2] Criar o helper `seedWorstCaseRoom(server)` para o cenário de **pior caso** (R15): conecta 30 clientes, cadastra 50 histórias, cada uma com título de 200 caracteres, descrição de 2.000 caracteres e link `https://` de 2.000 caracteres, faz os 30 votarem e revela; devolve os clientes e o tamanho em bytes do `room:state` revelado, com um teste que verifica que cada item de `view.stories` tem exatamente as chaves `id`, `title`, `status` e `finalEstimate` (sem `description` nem `link`), que só `currentStory` traz descrição e link, e que imprime o tamanho do snapshot (esperado ~40 KB), em `apps/server/test/support/worst-case.ts` e `apps/server/test/worst-case-snapshot.test.ts` (depende de T074)

**Checkpoint**: US1 + US2 formam o MVP utilizável: votar às cegas e revelar com resultado idêntico para todos, com o snapshot de pior caso verificado.

---

## Fase 5: História de Usuário 3 - Reiniciar rodada, registrar estimativa e avançar (Prioridade: P2)

**Objetivo**: reiniciar a rodada, registrar a estimativa final com sugestão, pular histórias e avançar automaticamente pela fila de pendentes.

**Teste independente**: revelar, reiniciar e ver os votos limpos para todos; revelar de novo, registrar a estimativa, avançar e ver a anterior com a estimativa registrada (quickstart V3).

### Testes de domínio da US3 (escrever primeiro; devem FALHAR) ⚠️

- [X] T082 [P] [US3] Escrever os testes de nova rodada, que devem falhar: `round:reset` por não facilitador → `NOT_FACILITATOR`; sem história atual → `NO_CURRENT_STORY`; a partir de `voting` ou `revealed`, cria rodada com `number + 1`, `status: "voting"`, `votes` vazio e `revealed: null`, e emite `roundReset` com `roundNumber` (FR-022), com `version + 1` e `lastActivityAt = now`, em `packages/domain/test/round-reset.test.ts`
- [X] T083 [P] [US3] Acrescentar aos testes de histórias, que devem falhar: `story:finalize` com rodada em `voting` → `ROUND_NOT_REVEALED`; com `estimate` `"?"`, `"☕"` ou `4` → `INVALID_ESTIMATE`; com carta numérica, a história vira `estimated` com `finalEstimate` e emite `storyFinalized`; `story:skip` sem atual → `NO_CURRENT_STORY`, e com atual vira `skipped` com `finalEstimate: null` e emite `storySkipped`; depois de `finalize` ou `skip`, a primeira `pending` em ordem de cadastro vira `current` com rodada nova (`number: 1`) e emite `storyStarted` (FR-025); sem pendentes, `currentStoryId = null` e `round = null`; `story:update` em `pending` ou `current` altera título, descrição e link com as mesmas validações; `story:update` e `story:remove` em `estimated` ou `skipped` → `STORY_NOT_EDITABLE`; `story:remove` na `current` → `STORY_NOT_EDITABLE`; id inexistente → `STORY_NOT_FOUND`; `getStoryDetails` por não facilitador → `NOT_FACILITATOR`, id inexistente → `STORY_NOT_FOUND`, sessão encerrada → `SESSION_ENDED`, e devolve `{ id, title, description, link }` sem alterar a sala (nem `version`, nem `lastActivityAt`); `finalize`, `skip`, `update` e `remove` aceitos devolvem `version + 1` e `lastActivityAt = now`, em `packages/domain/test/stories.test.ts`

### Implementação de domínio da US3

- [X] T084 [US3] Implementar o ramo `round:reset` de `applyCommand` até T082 passar, em `packages/domain/src/commands.ts` (depende de T082)
- [X] T085 [US3] Implementar os ramos `story:finalize`, `story:skip`, `story:update` e `story:remove`, e o avanço automático para a próxima pendente, até T083 passar, em `packages/domain/src/commands.ts` (depende de T083, T084)
- [X] T086 [US3] Implementar a consulta pura `getStoryDetails(room, actorId, storyId)` e exportá-la em `packages/domain/src/index.ts`, em `packages/domain/src/stories.ts` (depende de T083)

### Testes e implementação do servidor da US3

- [X] T087 [US3] Escrever o teste de integração do fluxo de rodadas, que deve falhar: `round:reset` limpa os votos para todos os clientes e emite `roundReset`; `story:finalize` com 5 avança para a próxima pendente e todos recebem a anterior com `finalEstimate: 5`; `story:skip` registra "sem estimativa"; `story:get` devolve descrição e link de uma pendente ao facilitador e **não** gera `room:state` para nenhum cliente; `story:update` e `story:remove` refletem na lista de todos, em `apps/server/test/round-flow.test.ts`
- [X] T088 [US3] Implementar os handlers `round:reset`, `story:finalize`, `story:skip`, `story:update`, `story:remove` e `story:get` (consulta sem broadcast) até T087 passar, em `apps/server/src/socket-handlers.ts` (depende de T085, T086, T087)
- [X] T089 [US3] Acrescentar à medição de latência do servidor o cenário de **pior caso** (R10, R15, quickstart V7), usando `seedWorstCaseRoom` (T081): 30 participantes e 50 histórias com título de 200, descrição de 2.000 e link de 2.000 caracteres, e a rodada revelada; 5 ações de aquecimento descartadas e 100 ações medidas alternando `round:reset` e uma nova revelação (com os 30 votos refeitos antes de cada `round:reveal`, fora da medição), cronometrando do `emit` do facilitador até a chegada do `room:state` com a `version` correspondente em todos os outros 29 clientes; acrescentar também a amostra **avançar** ao cenário típico do T065: 20 `story:skip` sequenciais numa sala de 30 clientes com 20 histórias pendentes curtas; em todas as amostras, as ações são **sequenciais** (a próxima só sai depois que a anterior chegou a todos, e os votos refeitos são enviados por clientes diferentes), para que nenhum socket passe de 20 eventos/s e receba `RATE_LIMITED`; imprimir p50, p95 e máximo de cada ação e cenário e falhar se algum p95 for ≥ 300 ms (SC-003, SC-007), em `apps/server/test/latency.test.ts` (depende de T065, T081, T088)

### Implementação web da US3

- [X] T090 [P] [US3] Implementar o diálogo de estimativa final com `<dialog>` nativo e foco gerenciado: só cartas numéricas como radios, `suggestedEstimate` pré-selecionado quando houver, nenhuma pré-seleção quando for `null` (com o texto "Sem sugestão: escolha uma carta, reinicie a rodada ou pule a história"), e os botões "Registrar", "Reiniciar rodada" e "Pular história", em `apps/web/src/components/FinalizeDialog.tsx` e `apps/web/src/components/FinalizeDialog.module.css`
- [X] T091 [P] [US3] Implementar a fila de histórias com estado ("pendente", "em estimativa", "estimada em {valor}", "sem estimativa"), e, para o facilitador, "Editar" (busca descrição e link com `story:get` e abre `StoryForm` em modo edição) e "Remover" só em pendentes, em `apps/web/src/components/StoryQueue.tsx` e `apps/web/src/components/StoryQueue.module.css`
- [X] T092 [US3] Acrescentar o modo edição ao formulário de história (valores iniciais e `story:update`), em `apps/web/src/components/StoryForm.tsx` (depende de T091)
- [X] T093 [US3] Acrescentar aos controles do facilitador "Reiniciar rodada" (a qualquer momento com história atual), "Registrar estimativa" (abre `FinalizeDialog`, só com a rodada revelada) e "Pular história", e, sem história atual, o convite "Cadastre uma nova história" com o `StoryForm`; anunciar `roundReset`, `storyFinalized` e `storySkipped` com os textos de `pt-BR.ts`, em `apps/web/src/components/FacilitatorControls.tsx` e `apps/web/src/pages/RoomPage.tsx` (depende de T090–T092)

### E2E e acessibilidade da US3

- [X] T094 [P] [US3] Escrever o E2E do fluxo crítico "iniciar nova rodada" e do avanço: cadastrar 3 histórias de antemão; revelar e reiniciar, e todos os contextos voltam às cartas ocultas e podem votar de novo; revelar com consenso em 5, e "Registrar estimativa" vem com 5 sugerido; confirmar, e a próxima pendente vira atual para todos; na segunda, votos 5 e 8 sugerem 8; escolher 5 e registrar; na terceira, só ? e ☕, sem sugestão; pular, e ela fica "sem estimativa"; sem pendentes, aparece o convite para cadastrar outra história; editar e remover uma pendente; num segundo teste (SC-009), 5 contextos estimam **10 histórias** em sequência na mesma sala, votando, revelando e registrando cada uma, sem recarregar a página nem recriar a sala, e no fim a fila mostra as 10 com suas estimativas, em `e2e/flow.spec.ts`
- [X] T095 [US3] Acrescentar às verificações axe o diálogo de estimativa aberto (com e sem sugestão), a fila de histórias e o formulário em modo edição, nos projetos `chromium` e `mobile-360`, em `e2e/a11y.spec.ts` (depende de T080)

**Checkpoint**: US1, US2 e US3 funcionam juntas, e cada uma continua testável sozinha.

---

## Fase 6: História de Usuário 4 - Resumo das histórias estimadas (Prioridade: P2)

**Objetivo**: resumo parcial a qualquer momento, encerramento irreversível com confirmação, sala somente leitura e cópia como texto simples.

**Teste independente**: estimar duas histórias, encerrar a sessão e ver em todos os contextos a lista com título, estimativa e soma; abrir o link num contexto novo e ver só o resumo (quickstart V4).

### Testes de domínio da US4 (escrever primeiro; devem FALHAR) ⚠️

- [X] T096 [P] [US4] Escrever os testes do resumo, que devem falhar: `buildSummary(room)` traz só histórias com `status ∈ {estimated, skipped}`, em ordem de cadastro, com `finalEstimate` ou `null` ("sem estimativa"), e `total` igual à soma de `finalEstimate` das estimadas (5 + 5 → 10; sala sem estimadas → 0); `formatSummaryText(summary)` gera texto simples com uma linha por história no formato `{título}: {estimativa}` ou `{título}: sem estimativa` e uma linha final `Total: {total}`; `toRoomView` passa a trazer o `summary` real, em `packages/domain/test/summary.test.ts`
- [X] T097 [P] [US4] Escrever os testes de encerramento, que devem falhar: `session:end` por não facilitador → `NOT_FACILITATOR`; aceito, `session` vira `"ended"`, emite `sessionEnded` e devolve `version + 1` e `lastActivityAt = now`; depois disso, **todos** os comandos de escrita (`story:*`, `vote:*`, `round:*`, `session:end`) e `getStoryDetails` → `SESSION_ENDED` (FR-028a); o `join` com sessão encerrada já é coberto pelo T041; `toRoomView(room, null)` devolve `me: null` com o resumo, em `packages/domain/test/session.test.ts`

### Implementação de domínio da US4

- [X] T098 [US4] Implementar `buildSummary` e `formatSummaryText` e usar `buildSummary` em `toRoomView`, até T096 passar, em `packages/domain/src/summary.ts` e `packages/domain/src/view.ts` (depende de T096)
- [X] T099 [US4] Implementar o ramo `session:end` de `applyCommand` até T097 passar e exportar `buildSummary` e `formatSummaryText` em `packages/domain/src/index.ts`, em `packages/domain/src/commands.ts` (depende de T097, T098)

### Testes e implementação do servidor da US4

- [X] T100 [US4] Escrever o teste de integração do encerramento, que deve falhar: o facilitador encerra, e todos recebem `room:state` com `session: "ended"` e o resumo, seguido de `sessionEnded`; um cliente novo que chama `room:peek` recebe `ended`, e `room:join` sem nome recebe `ok` com `view` somente leitura (`me: null`) e **sem** `token`, sem criar participante; qualquer comando de escrita e `story:get` → `SESSION_ENDED`; acessos de visitante (`room:peek` e `room:join` somente leitura) atualizam `lastActivityAt` (R6), em `apps/server/test/session-end.test.ts`
- [X] T101 [US4] Implementar o handler `session:end` e o ramo de sessão encerrada de `room:peek` e `room:join` até T100 passar, em `apps/server/src/socket-handlers.ts` (depende de T099, T100)

### Implementação web da US4

- [X] T102 [P] [US4] Implementar o resumo com a lista (título e estimativa ou "sem estimativa"), o total e o botão "Copiar resumo" com `navigator.clipboard.writeText(formatSummaryText(summary))` e o anúncio "Resumo copiado.", em `apps/web/src/components/Summary.tsx` e `apps/web/src/components/Summary.module.css`
- [X] T103 [US4] Acrescentar aos controles do facilitador "Encerrar sessão" com `<dialog>` de confirmação ("Encerrar é irreversível: a sala fica somente leitura."), também oferecido no convite sem histórias pendentes, em `apps/web/src/components/FacilitatorControls.tsx` (depende de T093)
- [X] T104 [US4] Integrar à sala: botão "Ver resumo parcial" que mostra o `Summary` durante a sessão; com `session === "ended"`, modo somente leitura que mostra só o `Summary` e esconde `Deck`, formulários e controles; com `peek` `ended`, entrar sem pedir nome; anunciar `sessionEnded` como "Sessão encerrada. Veja o resumo.", em `apps/web/src/pages/RoomPage.tsx` (depende de T102, T103)

### E2E e acessibilidade da US4

- [X] T105 [P] [US4] Escrever o E2E do resumo com `context.grantPermissions(["clipboard-read", "clipboard-write"])`: estimar duas histórias em 5; ver o resumo parcial; encerrar com confirmação, e todos os contextos mostram o resumo com total 10 e nenhuma ação de voto ou de facilitador; "Copiar resumo" coloca na área de transferência o texto de `formatSummaryText`; um contexto novo abre o link e vê o resumo sem pedir nome, em `e2e/summary.spec.ts`
- [X] T106 [US4] Acrescentar às verificações axe o resumo parcial, o diálogo de confirmação de encerramento e a sala encerrada vista por um visitante, nos projetos `chromium` e `mobile-360`, em `e2e/a11y.spec.ts` (depende de T095)

**Checkpoint**: a jornada da cerimônia está completa de ponta a ponta.

---

## Fase 7: História de Usuário 5 - Conexão resiliente e estado visível (Prioridade: P2)

**Objetivo**: reconexão com recuperação de presença, papel e voto; tolerância de 2 min; transferência automática do facilitador; reentrada de ex-participantes; expiração por inatividade; indicador de conexão.

**Teste independente**: votar, derrubar a conexão de um contexto, restabelecê-la e ver a pessoa na lista com o mesmo nome, papel e voto, com o indicador passando por "reconectando" e voltando a "conectado" (quickstart V5).

### Testes de domínio da US5 (escrever primeiro; devem FALHAR) ⚠️

- [X] T107 [P] [US5] Acrescentar aos testes de presença, que devem falhar: `join` com `token` de alguém da lista restaura nome, papel e voto, incrementa `connectionCount`, limpa `disconnectedAt` e emite `participantReconnected` se estava desconectado; duas abas (dois `connect` com o mesmo token) mantêm a pessoa conectada até o último `disconnect`; `disconnect` que leva `connectionCount` a 0 emite `participantDisconnected`; `join` com `token` de ex-participante e `lastDisplayName` livre reinsere como participante com **novo** `joinSeq`, sem voto anterior e sem papel de facilitador, emitindo `participantJoined` (FR-031); com o nome em uso e sem `displayName` → `NAME_TAKEN`; repetindo com `displayName` livre, mantém o mesmo token; com `facilitatorId === null`, o próximo `join` ou `connect` bem-sucedido (inclusive do facilitador original) torna a pessoa facilitadora e emite `facilitatorChanged`; reconexão de alguém da lista com a sala cheia é aceita (não é `ROOM_FULL`), em `packages/domain/test/presence.test.ts`
- [X] T108 [P] [US5] Escrever os testes da varredura, que devem falhar (R6, R7): `sweep(room, now)` mantém quem tem `now - disconnectedAt` = 119.999 ms e remove quem tem exatamente 120.000 ms (`disconnectedAt + 120_000 <= now`), registrando-o em `formerMembers` com `lastDisplayName` e emitindo `participantLeft`; descarta o voto do removido se a rodada está em `voting` e mantém os votos já revelados; se o removido era o facilitador, transfere ao **conectado** com menor `joinSeq` (ignorando desconectados dentro da tolerância) e emite `facilitatorChanged`; sem ninguém conectado, `facilitatorId = null`; nunca há dois facilitadores; `expired` é `true` quando `lastActivityAt + 43_200_000 <= now`, inclusive com a sessão encerrada, e `false` 1 ms antes; uma varredura sem mudanças não incrementa `version`, em `packages/domain/test/sweep.test.ts`

### Implementação de domínio da US5

- [X] T109 [US5] Implementar a reconexão por token, a reentrada de ex-participantes e a atribuição do papel vago em `join` e `connect` até T107 passar, em `packages/domain/src/presence.ts` (depende de T107)
- [X] T110 [US5] Implementar `sweep(room, now, { graceMs, idleTtlMs })` devolvendo `{ room, events, expired }` até T108 passar e exportá-la em `packages/domain/src/index.ts`, em `packages/domain/src/sweep.ts` (depende de T108, T109)

### Testes de integração do servidor da US5 (escrever antes da implementação) ⚠️

- [X] T111 [P] [US5] Escrever o teste de reconexão com `ManualClock`, que deve falhar: B vota 5 e o socket cai; os demais veem B como desconectado; B conecta um socket novo e chama `room:join` com o token, e recebe o mesmo nome, papel e `me.vote = 5`; com a rodada revelada ou reiniciada enquanto B estava fora, B recebe o estado atual; depois de `advance(120_000)`, B sai da lista, e ao voltar reentra com o mesmo nome e sem voto; com o nome tomado, recebe `NAME_TAKEN` e entra ao repetir com outro `displayName`, em `apps/server/test/reconnect.test.ts`
- [X] T112 [P] [US5] Escrever o teste de transferência do facilitador com `ManualClock`, que deve falhar: o facilitador A cai; dentro de 2 min, A reconecta e recupera o papel; noutro cenário, depois de `advance(120_000)` com B (entrou antes) e C conectados, B vira facilitador, todos recebem `room:state` e `facilitatorChanged`, e A volta como participante comum; com todos desconectados além da tolerância, o papel fica vago e vai para o primeiro que se conectar, em `apps/server/test/facilitator-transfer.test.ts`
- [X] T113 [P] [US5] Escrever o teste de expiração com `ManualClock`, que deve falhar: depois de `advance(43_200_000)` sem atividade, os sockets da sala recebem `room:expired` e são desconectados, a sala sai do registro e `room:peek` devolve `not_found`; uma atividade a 1 ms do limite adia a expiração; sala encerrada só com acessos de visitante continua viva enquanto houver acesso, em `apps/server/test/expiration.test.ts`

### Implementação do servidor da US5

- [X] T114 [US5] Implementar o varredor no `RoomRegistry`: um único `scheduler.every(SWEEP_INTERVAL_MS)` que chama `sweep` em cada sala, faz broadcast quando há eventos, emite `room:expired`, desconecta os sockets e remove a sala quando `expired`, usando `DISCONNECT_GRACE_MS` e `ROOM_IDLE_TTL_MS` do `config`, em `apps/server/src/room-registry.ts` (depende de T110)
- [X] T115 [US5] Estender o handler `room:join` para reconexão por token, reentrada de ex-participante e `NAME_TAKEN`, e o `disconnect` do socket para várias abas, até T111–T113 passarem, em `apps/server/src/socket-handlers.ts` (depende de T109, T111, T112, T113, T114)

### Implementação web da US5

- [X] T116 [US5] Repetir `room:join` com o token salvo **em todo evento `connect`** do socket; tratar `NAME_TAKEN` na reentrada abrindo o formulário de nome e repetindo com o mesmo token; com `room:expired`, apagar o token e mostrar "sala expirada" com "Criar nova sala", em `apps/web/src/realtime/room-store.ts` e `apps/web/src/pages/RoomPage.tsx` (depende de T055)
- [X] T117 [P] [US5] Implementar o estado da conexão no store (R11), derivado **só do estado do socket**, sem usar `navigator.onLine`: "conectado" quando o socket está conectado e o `room:join` foi confirmado; "reconectando" desde a queda e durante os primeiros 30 s de tentativas; "desconectado" depois de 30 s sem sucesso, sem parar de tentar em segundo plano e voltando a "conectado" quando uma tentativa der certo. Ouvir os eventos `disconnect` e `connect` do socket e `reconnect_attempt` do Manager. A ação "Tentar agora" chama `socket.connect()`. Para cumprir o SC-006, chamar também `socket.connect()` no evento `online` da janela: isso só antecipa a tentativa e não decide o estado exibido. Arquivo: `apps/web/src/realtime/room-store.ts`
- [X] T118 [US5] Implementar o indicador de conexão sempre visível no cabeçalho, com ícone e texto ("Conectado", "Reconectando…", "Desconectado"), botão "Tentar agora" no estado desconectado e anúncio de cada mudança na região `role="status"`, em `apps/web/src/components/ConnectionIndicator.tsx` e `apps/web/src/components/ConnectionIndicator.module.css` (depende de T117)
- [X] T119 [US5] Integrar à sala o `ConnectionIndicator`, a marcação de desconectado na `ParticipantList` e o anúncio de `facilitatorChanged` ("{nome} agora é o facilitador."), em `apps/web/src/pages/RoomPage.tsx` e `apps/web/src/components/ParticipantList.tsx` (depende de T116, T118)

### E2E e acessibilidade da US5

- [X] T120 [P] [US5] Escrever o E2E de reconexão. **Passo inicial de verificação**: antes dos cenários, um teste confirma que `contextB.setOffline(true)` derruba o socket já aberto de B (o servidor detecta a queda e A vê Beto como desconectado em até 20 s). Se não derrubar, os cenários derrubam a conexão com o fallback da T121 (`contextB.setOffline(true)` seguido de `pageB.evaluate(() => window.__socket.io.engine.close())`); registrar no PR qual caminho foi adotado. Este arquivo só contém a verificação e os testes; as mudanças de código e de configuração do fallback são da T121. Cenários: B vota 5; depois de derrubar a conexão de B (pelo caminho adotado), o indicador de B mostra "Reconectando…" em até **20 s** (detecção ≤ 15 s; o indicador usa só o estado do socket, mesmo com `navigator.onLine` falso) e A vê Beto como desconectado; `setOffline(false)` logo depois faz B voltar com o voto 5 e "Conectado", medindo que a restauração ocorre em até 5 s após a rede voltar (SC-006); num teste marcado com `test.slow()`, B fica offline, o indicador passa a "Desconectado" em até **50 s** (detecção ≤ 15 s mais os 30 s contados a partir dela) e, com `setOffline(false)` ainda dentro dos 2 min de tolerância, volta sozinho a "Conectado" com o voto mantido; fechar a página de B e reabrir o link no mesmo contexto faz Beto voltar sem digitar o nome; com a rodada revelada enquanto B está offline, ao voltar B vê o resultado, em `e2e/reconnect.spec.ts`
- [X] T121 [US5] **Não necessária: a verificação do T120 confirmou que `setOffline(true)` derruba o socket aberto (queda detectada em ~15 s nos dois lados), então o fallback não foi implementado.** **Condicional: só se a verificação do T120 mostrar que `setOffline` não derruba o socket.** Implementar o fallback de [research R11](./research.md#r11-estado-da-conexão-no-cliente-fr-033), dono das três mudanças: (a) em `apps/web/src/realtime/socket.ts`, expor `window.__socket` (com a declaração de tipo global correspondente) **somente** quando `import.meta.env.MODE === "e2e"`, de modo que o build de produção nunca o exponha; (b) em `package.json`, criar o script `build:e2e` (`tsc -b && npm run build -w apps/web -- --mode e2e`); (c) em `playwright.config.ts`, fazer o `webServer` usar `npm run build:e2e && npm start`, mantendo o `env` do T010. Depois, confirmar que os testes do T120 e do T122 passam com o fallback (depende de T120)
- [X] T122 [US5] Acrescentar às verificações axe o indicador nos estados "Reconectando…" (esperado com timeout de 20 s depois de derrubar a conexão, pelo mesmo caminho adotado no T120) e "Desconectado" (esperado com timeout de 50 s, num teste com `test.slow()`) e a mensagem de sala expirada, nos projetos `chromium` e `mobile-360`, em `e2e/a11y.spec.ts` (depende de T106)

**Checkpoint**: todas as histórias P1 e P2 funcionam, com recuperação de conexão testada em domínio, servidor e navegador.

---

## Fase 8: História de Usuário 6 - Uso no celular, por teclado e por leitor de tela (Prioridade: P3)

**Objetivo**: verificar de forma explícita, e corrigir onde preciso, o uso a 360 px, só por teclado, com leitor de tela e com movimento reduzido em toda a jornada.

**Teste independente**: percorrer a jornada completa (criar, entrar, votar, revelar, reiniciar, avançar, resumo) a 360 px, só com teclado, com zero violações do axe e com movimento reduzido (quickstart V6).

- [X] T123 [P] [US6] **Revisado: nenhum CSS precisou mudar (o `body` já aplica `overflow-wrap: anywhere` e todos os controles têm 44 px); o T127 confirma a 360 px com os textos mais longos permitidos. Só o estilo de `aria-disabled` passou para `global.css`.** Revisar todos os `*.module.css` para mobile first a 360 px: nenhum elemento com largura fixa acima da viewport, textos longos (títulos de 200 caracteres, links de 2.000) com `overflow-wrap: anywhere`, alvos de toque de pelo menos 44×44 px, em `apps/web/src/styles/` e `apps/web/src/components/*.module.css`
- [X] T124 [P] [US6] Revisar a ordem de foco e o foco visível em todas as telas e diálogos (foco inicial e retorno ao fechar `FinalizeDialog` e a confirmação de encerramento; foco no título da sala ao entrar), sem `tabindex` positivo, em `apps/web/src/pages/RoomPage.tsx`, `apps/web/src/components/FinalizeDialog.tsx` e `apps/web/src/components/FacilitatorControls.tsx`
- [X] T125 [P] [US6] **Revisado: as três animações já seguem as regras; nenhuma roda em handler, então o `contextSafe` não é necessário.** Revisar que todas as animações GSAP (`ParticipantList`, `RevealedCards`, `RoundResult`) usam `motion.ts`, ficam dentro de `useGSAP` com `contextSafe` nos handlers e revertem ao desmontar, e que com `(prefers-reduced-motion: reduce)` a revelação é só uma transição de opacidade de até 150 ms (FR-038, Princípio V), em `apps/web/src/components/` e `apps/web/src/animation/motion.ts`
- [X] T126 [US6] Escrever o E2E da jornada completa só por teclado (projeto `chromium`): criar a sala, entrar com um segundo contexto, cadastrar a história, escolher e trocar a carta com Tab, setas e Espaço, retirar o voto, revelar, reiniciar, registrar a estimativa, avançar, encerrar e copiar o resumo, sem nenhum clique de mouse, conferindo em cada passo que o elemento focado tem contorno visível, em `e2e/a11y.spec.ts` (depende de T122)
- [X] T127 [US6] Escrever o E2E da jornada completa a 360 px (projeto `mobile-360`), verificando em cada tela que `document.documentElement.scrollWidth <= window.innerWidth` (sem rolagem horizontal, FR-034), e rodando `expectNoA11yViolations` em cada tela, em `e2e/a11y.spec.ts` (depende de T126)
- [X] T128 [US6] Escrever o E2E com `page.emulateMedia({ reducedMotion: "reduce" })`: na revelação, as cartas não recebem `rotationY` (transform sem rotação) e os valores ficam visíveis imediatamente; rodar `expectNoA11yViolations` na sala revelada, em `e2e/a11y.spec.ts` (depende de T127)
- [X] T129 [US6] Escrever o E2E dos anúncios a leitores de tela: o texto da região `role="status"` muda para "{nome} entrou na sala.", "Votos revelados. Média 4,3. Sem consenso.", "Votos revelados. Média 8,0. Consenso em 8." e para a mudança de conexão, em `e2e/a11y.spec.ts` (depende de T128)

**Checkpoint**: todas as histórias estão completas, e a acessibilidade e o uso móvel estão verificados de forma automatizada (SC-008).

---

## Fase 9: Polimento e pontos transversais

**Objetivo**: privacidade, segurança HTTP, documentação e validação final.

- [ ] T130 [P] Escrever o teste de logs: capturar a saída do logger durante uma jornada completa (criar com "Ana", entrar com "Beto", cadastrar "Login com e-mail", votar 5 e 8, revelar, registrar, encerrar) e garantir que nenhuma linha contém "Ana", "Beto", "Login com e-mail", o texto `"card"`, o ID da sala nem nenhum token, e que toda linha é JSON com `ts`, `level`, `event` e `roomRef` (FR-039, R16), em `apps/server/test/logging.test.ts`
- [ ] T131 [P] Escrever o teste HTTP: `GET /healthz` responde `200` com `instanceId`; `GET /` e `GET /r/<qualquer>` servem o `index.html` com `Content-Security-Policy`, `Referrer-Policy: no-referrer` e `X-Content-Type-Options: nosniff`; `GET /../package.json` não escapa de `apps/web/dist`; payload acima de 16 KB é recusado pelo Socket.IO, em `apps/server/test/http.test.ts`
- [ ] T132 Corrigir o que T130 e T131 apontarem, em `apps/server/src/logger.ts`, `apps/server/src/static.ts` e `apps/server/src/socket-handlers.ts` (depende de T130, T131)
- [ ] T133 [P] Escrever o `README.md` em pt-BR com pré-requisitos, scripts, variáveis (`PORT`, `ROOM_IDLE_TTL_MS`, `DISCONNECT_GRACE_MS`), a restrição de **uma única instância** e o aviso de que um reinício apaga as salas, em `README.md`
- [ ] T134 Remover `--passWithNoTests` do script `test` e `--pass-with-no-tests` do script `test:e2e` em `package.json`, para que uma suíte vazia volte a falhar; conferir que nenhum texto da interface está fora de `apps/web/src/i18n/pt-BR.ts` (FR-041; o `react/jsx-no-literals` cobre o JSX, e a revisão cobre as props); rodar `npm run format:check && npm run lint && npm run typecheck && npm test && npm run build && npm run test:e2e` localmente e conferir que a CI passa no PR, com os números de p50, p95 e máximo dos cenários típico e pior caso registrados, em `.github/workflows/ci.yml`
- [ ] T135 Executar à mão os cenários V1–V8 do [quickstart](./quickstart.md) pelo menos uma vez num celular real e registrar o resultado na descrição do PR. Nessa rodada, validar à mão (sem teste automatizado) e cronometrar o **SC-001** (criar a sala e copiar o link em menos de 30 s a partir da página inicial) e o **SC-002** (entrar pelo link em menos de 15 s, informando só o nome), também registrando os tempos no PR, em `specs/001-planning-poker-mvp/quickstart.md`

---

## Dependências e ordem de execução

### Dependências entre fases

- **Setup (Fase 1)**: sem dependências.
- **Fundação (Fase 2)**: depende do Setup e **bloqueia** todas as histórias.
- **US1 (Fase 3, P1)**: depende só da Fundação.
- **US2 (Fase 4, P1)**: depende da US1 (precisa de história atual e votos para revelar).
- **US3 (Fase 5, P2)**: depende da US2 (finalizar exige rodada revelada).
- **US4 (Fase 6, P2)**: depende da US3 (o resumo lista histórias estimadas ou puladas); o encerramento em si só depende da US1.
- **US5 (Fase 7, P2)**: depende só da US1 (presença e voto); pode correr em paralelo com US2–US4 se houver gente.
- **US6 (Fase 8, P3)**: depende de todas as histórias que ela verifica (US1–US5).
- **Polimento (Fase 9)**: depende das histórias desejadas.

### Grafo de conclusão das histórias

```text
Setup → Fundação → US1 ─┬─▶ US2 ─▶ US3 ─▶ US4 ─┐
                        │                      ├─▶ US6 ─▶ Polimento
                        └─▶ US5 ───────────────┘
```

### Dentro de cada história

- **Testes de domínio antes da implementação de domínio** (Princípio II): T014→T016, T015→T017, T018→T019, T020→T021, T041→T045, T042→T046, T043→T047, T044→T048, T067→T070, T068→T071, T069→T072, T082→T084, T083→T085/T086, T096→T098, T097→T099, T107→T109, T108→T110. O teste precisa falhar antes de a implementação começar.
- Testes de integração do servidor antes dos handlers: T051/T052→T053, T073→T074, T087→T088, T100→T101, T111–T113→T115.
- O `broadcast` (T050) entra na US1, depois do `toRoomView` (T048/T049), para que a Fundação compile sem depender de código das histórias.
- Latência: o cenário típico (T065, T066: votar e entrar) entra na US1, e a amostra "avançar" entra com o T089; o pior caso tem o seed na US2 (T081) e a medição na US3 (T089), porque precisa do `round:reset` para gerar snapshots repetidos da sala revelada.
- Domínio → servidor → web → E2E, axe e latência.
- `packages/domain/src/commands.ts`, `apps/server/src/socket-handlers.ts`, `apps/web/src/pages/RoomPage.tsx` e `e2e/a11y.spec.ts` são editados por várias tarefas: essas tarefas são sequenciais e não levam [P].

### Oportunidades de paralelismo

- Setup: T003–T009 em paralelo depois de T001/T002.
- Fundação: T014 e T015; T016 e T017; T022–T026, T028 e T032; T033–T038; T040.
- US1: os quatro testes de domínio T041–T044; os testes de servidor T051 e T052; os componentes T055, T056 e T058–T061; e T063–T066 (E2E, axe e as duas latências).
- US2: T067–T069; T075–T077; T079 e T081 com as tarefas web.
- US3: T082 e T083; T090 e T091.
- US4: T096 e T097; T102 com T100.
- US5: T107 e T108; T111–T113; T117 com T116.
- US6: T123–T125.
- Polimento: T130, T131 e T133.
- Com o time dividido, a US5 pode correr em paralelo com US2–US4 depois da US1.

---

## Exemplos de execução paralela

### US1

```bash
# Testes de domínio (todos devem falhar primeiro):
Task: "T041 Testes de entrada em packages/domain/test/presence.test.ts"
Task: "T042 Testes de cadastro da história atual em packages/domain/test/stories.test.ts"
Task: "T043 Testes de voto em packages/domain/test/votes.test.ts"
Task: "T044 Testes de visão filtrada em packages/domain/test/view.test.ts"

# Componentes web, depois do domínio:
Task: "T058 ParticipantList.tsx"
Task: "T059 StoryForm.tsx"
Task: "T060 StoryPanel.tsx"
Task: "T061 Deck.tsx"

# Verificações, com a US1 implementada:
Task: "T063 e2e/voting.spec.ts"
Task: "T064 e2e/a11y.spec.ts (telas da US1)"
Task: "T065 apps/server/test/latency.test.ts (cenário típico)"
Task: "T066 e2e/latency.spec.ts"
```

### US2

```bash
Task: "T067 packages/domain/test/round-result.test.ts"
Task: "T068 packages/domain/test/reveal.test.ts"
Task: "T069 cenários revealed em packages/domain/test/view.test.ts"

Task: "T075 FacilitatorControls.tsx"
Task: "T076 RevealedCards.tsx"
Task: "T077 RoundResult.tsx"
```

### US5

```bash
Task: "T107 reconexão e reentrada em packages/domain/test/presence.test.ts"
Task: "T108 packages/domain/test/sweep.test.ts"

Task: "T111 apps/server/test/reconnect.test.ts"
Task: "T112 apps/server/test/facilitator-transfer.test.ts"
Task: "T113 apps/server/test/expiration.test.ts"
```

---

## Estratégia de implementação

### MVP primeiro (US1 + US2)

1. Fase 1 (Setup) e Fase 2 (Fundação).
2. Fase 3 (US1): **parar e validar** com o quickstart V1, o `voting.spec.ts`, o axe e a latência típica.
3. Fase 4 (US2): **parar e validar** com o V2, o `reveal.spec.ts` e o snapshot de pior caso (a medição de latência do pior caso entra na US3, que traz o `round:reset`).
4. US1 + US2 já são um Planning Poker utilizável para uma história por vez: dá para publicar ou demonstrar.

### Entrega incremental

1. Setup + Fundação → base pronta.
2. US1 → votar às cegas (demonstração).
3. US2 → revelar (MVP).
4. US3 → várias histórias por sessão.
5. US4 → resumo e encerramento.
6. US5 → resiliência de rede (pode vir antes de US3/US4 se as cerimônias forem em redes instáveis).
7. US6 → verificação completa de acessibilidade e mobile.
8. Polimento → privacidade, segurança e documentação.

Cada história acrescenta valor sem quebrar as anteriores: a CI roda toda a suíte (domínio, servidor, E2E, axe e latência) a cada PR.

### Time em paralelo

1. Todos juntos em Setup + Fundação.
2. Depois da US1: pessoa A segue US2 → US3 → US4; pessoa B faz US5.
3. US6 e Polimento em conjunto no final.

---

## Notas

- [P] = arquivos diferentes e nenhuma dependência de tarefa incompleta.
- [USn] liga a tarefa à história, para rastreabilidade.
- Em `packages/domain`, confirmar que o teste **falha** antes de implementar, e só integrar a regra com o teste passando (Princípio II).
- Medições de latência nunca têm a meta relaxada sem emenda à constituição; se ficarem instáveis na CI, investigar antes (riscos do plano).
- Fazer commit depois de cada tarefa ou grupo lógico, com mensagem em inglês.
- Parar em qualquer checkpoint para validar a história sozinha.
