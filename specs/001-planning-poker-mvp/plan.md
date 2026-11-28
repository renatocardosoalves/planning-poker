# Plano de Implementação: Planning Poker em Tempo Real (MVP)

> **Revisão (2026-11-28)**: as mudanças posteriores à aprovação foram revisadas e reaprovadas pelo time: na spec, o FR-009 (editar pendentes ou a atual, remover só pendentes) e as Premissas (inatividade de 12 h); no plano, a dependência de desenvolvimento `eslint-plugin-react`.
>
> **Revisão pendente (2026-11-28)**: a tipografia com a Montserrat hospedada localmente ([research R20](./research.md#r20-tipografia-montserrat-hospedada-localmente)) foi adotada durante a Fase 2 e entra no plano agora. Ela é aprovada pela revisão do PR que traz esta mudança.

**Branch**: `001-planning-poker-mvp` | **Data**: 2026-11-28 | **Spec**: [spec.md](./spec.md)

**Entrada**: especificação da funcionalidade em `specs/001-planning-poker-mvp/spec.md`, já esclarecida na sessão de 2026-11-28.

## Resumo

App web de Planning Poker em que um facilitador cria uma sala, compartilha um link, e os participantes entram só com um nome para votar às cegas com o baralho Fibonacci. A revelação é simultânea e mostra média, distribuição e consenso, e cada história fica com sua estimativa final registrada.

**Abordagem técnica**:
- Monorepo com npm workspaces:
  - `packages/domain` tem todas as regras como funções puras (testadas por TDD, sem rede, UI ou relógio real);
  - `apps/server` (Node.js + Socket.IO) é a única fonte da verdade, com o estado das salas em memória;
  - `apps/web` (Vite + React + TypeScript estrito, animações de feedback com GSAP).
- A cada mudança, o servidor envia a cada socket um **snapshot filtrado** para aquela pessoa. Antes da revelação, ele só traz quem votou, nunca os valores.
- A identidade é um token aleatório por pessoa e sala guardado no `localStorage`, o que permite recuperar presença, papel e voto após reconexão.
- Um varredor com relógio injetável aplica a tolerância de desconexão (2 min), a transferência automática de facilitador e a expiração por inatividade (12 h).

Os detalhes e as alternativas descartadas estão em [research.md](./research.md).

## Contexto Técnico

**Linguagem/Versão**: TypeScript (versão estável atual, ≥ 5.9) com `strict: true`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes` e `erasableSyntaxOnly`. Node.js 24 LTS no servidor, na CI e nas ferramentas.

**Dependências principais**:
- Servidor: `socket.io` 4.x e `sirv`.
- Web: `react` 19, `react-dom`, `socket.io-client` 4.x, `gsap` 3.x e `@gsap/react`.
- Build: `vite` e `@vitejs/plugin-react`.
- Justificativa de cada uma em [Acompanhamento de Complexidade](#acompanhamento-de-complexidade).

**Armazenamento**: nenhum banco. O estado fica em memória no processo do servidor (`Map<RoomId, Room>`) e é descartado após 12 h de inatividade. No cliente, `localStorage` guarda só o token de identidade por sala.

**Testes**:
- Vitest para `packages/domain` (unidade, TDD) e `apps/server` (integração com `socket.io-client` real e `ManualClock`).
- Playwright para E2E com múltiplos contextos de navegador, nos projetos `chromium` e `mobile-360`.
- `@axe-core/playwright` para WCAG 2.2 AA.
- Medição de latência p95 no Vitest (30 clientes) e no Playwright (2 contextos), conforme [research R10](./research.md#r10-medição-de-latência-princípio-iii-sc-003-e-sc-007). O `latency.test.ts` inclui um cenário de **pior caso**: 30 participantes e 50 histórias, cada uma com título de 200 caracteres, descrição de 2.000 caracteres e link de 2.000 caracteres. Com a lista de histórias enxuta, esse é o maior snapshot possível por sala, cerca de 40 KB, porque a descrição e o link só vão na história atual. O p95 deve continuar abaixo de 300 ms.

**Plataforma-alvo**:
- Navegadores modernos (as duas últimas versões de Chrome, Edge, Firefox e Safari, além de Safari iOS e Chrome Android), a partir de 360 px de largura.
- Servidor: uma única instância Node.js que serve o Socket.IO e os arquivos estáticos do front.

**Tipo de projeto**: aplicação web (front + servidor de tempo real) num monorepo com um pacote de domínio compartilhado.

**Metas de desempenho**:
- Ação de um participante exibida para os demais em menos de 300 ms no p95 (SC-003), mantida com 30 participantes (SC-007).
- Reconexão restaurada em até 5 s após a rede voltar (SC-006).
- Revelação animada em até 600 ms, sem atrasar a exibição do estado.

**Restrições**:
- Valores de voto nunca saem do servidor antes da revelação (FR-013).
- Sem coleta de dados pessoais além do nome e dos votos; logs sem nomes nem votos (FR-039).
- IDs de sala com 128 bits; tokens com 256 bits.
- Payload de até 16 KB e limite de 20 eventos/s por socket.
- Uma única instância: um reinício apaga as salas (risco aceito no MVP).

**Escala/Escopo**:
- Até 30 participantes por sala, até 50 histórias por sala e até 500 salas ativas por instância (pior caso de memória ~220 MB, abaixo de 256 MB; [research R15](./research.md#r15-limites-e-proteção-contra-abuso)).
- Duas telas (início e sala), com o resumo como estado da sala.
- 14 eventos cliente → servidor (13 comandos e a consulta `story:get`) e 3 servidor → cliente ([contracts](./contracts/socket-events.md)).
- Snapshot enxuto: a lista de histórias vai sem descrição e link, que seguem só em `currentStory`. O pior caso fica em ~40 KB por snapshot ([research R2 e R15](./research.md#r15-limites-e-proteção-contra-abuso)).

Não restou nenhum ponto marcado como NEEDS CLARIFICATION: os pontos em aberto foram resolvidos em [research.md](./research.md) (R1–R20).

## Verificação da Constituição

*PORTÃO: deve passar antes da Fase 0 e ser reavaliado após a Fase 1.*

Constituição v1.1.0. Resultado **pré-pesquisa: APROVADO**. Resultado **pós-design: APROVADO** (detalhes abaixo).

| Princípio | Exigência | Como o plano atende | Pré | Pós |
|---|---|---|---|---|
| **I. Simplicidade e MVP Primeiro** | Menor conjunto de funcionalidades; nada de abstração sem necessidade; toda dependência justificada; complexidade justificada no Acompanhamento de Complexidade | Escopo limitado à spec. Sem router, store global, biblioteca de schemas, ORM ou banco. Sem Express (`node:http` + `sirv`). IDs com `node:crypto` em vez de `nanoid`. Snapshot completo em vez de patches (R2). Toda dependência e os 3 workspaces justificados abaixo. | ✅ | ✅ |
| **II. Testes nas Regras de Negócio (INEGOCIÁVEL)** | TDD para votação, ocultação e revelação, média e consenso; integração ou E2E para criar, entrar, votar, revelar e nova rodada; suíte automática antes do merge; regras isoladas de rede, UI e relógio | `packages/domain` puro, recebendo `now` e IDs como parâmetro (R1, R6). Tabela de casos de teste de `computeRoundResult` em [data-model](./data-model.md). Teste estrutural de sigilo de `toRoomView`. Integração no servidor com `socket.io-client` e `ManualClock`. E2E com Playwright para todos os fluxos críticos. Em `tasks.md`, as tarefas de teste precedem as de implementação. A CI bloqueia o merge. | ✅ | ✅ |
| **III. Tempo Real Confiável** | Meta abaixo de 300 ms, **com forma de medição definida**; servidor como fonte da verdade; votos não enviados antes da revelação; reconexão recupera presença e voto; indicador de conexão | Servidor autoritativo; o cliente só exibe a visão recebida (R2). Filtro por destinatário em `toRoomView`. `room:join` com token a cada `connect` (R5). Medição de latência p95 em duas camadas na CI (R10). Indicador com três estados (R11). | ✅ | ✅ |
| **IV. Acessibilidade e Mobile First** | WCAG 2.2 AA; teclado; contraste; anúncios a leitores de tela; 360 px sem rolagem horizontal; verificação automatizada de a11y nos fluxos críticos | Componentes nativos (radio para cartas) e região `role="status"` com o mapeamento de anúncios em [contracts](./contracts/socket-events.md#mapeamento-de-eventos-para-anúncios-pt-br) (R19). Layout mobile first em CSS Modules. `eslint-plugin-jsx-a11y`. axe com tags `wcag22aa` em cada tela, nos projetos `chromium` e `mobile-360` (quickstart V6). Contraste verificado pelo axe e pelos tokens de cor definidos com razão ≥ 4,5:1 e ≥ 3:1. | ✅ | ✅ |
| **V. Animações com Propósito (GSAP)** | GSAP nas animações de feedback; só animações de propósito; `prefers-reduced-motion`; nunca bloquear nem atrasar o estado; limpeza ao desmontar | Três animações de feedback (virar as cartas, entrada de participante, destaque de consenso) com `useGSAP`, `contextSafe` e `gsap.matchMedia()` (R12). O estado é renderizado antes e o `room:event` chega depois do `room:state`. O `useGSAP` reverte o contexto ao desmontar. Hover e foco usam CSS. Um E2E roda com `reducedMotion: "reduce"`. | ✅ | ✅ |
| **VI. Privacidade e Acesso sem Atrito** | Só nome de exibição; dados mínimos; dados efêmeros com período de inatividade **definido no plano**; IDs criptograficamente seguros e não enumeráveis; logs sem nomes nem votos | Entrada só com nome. `localStorage` só com o token. **Inatividade definida: 12 h** (R6). ID de sala com `randomBytes(16)`, 128 bits; o `randomUUID` foi rejeitado por ter 122 bits (R4). Logs com `roomRef` em hash, sem nomes, votos, títulos nem tokens, e com teste dedicado (R16). `Referrer-Policy: no-referrer` (R14). | ✅ | ✅ |
| **VII. Código Legível e Consistente** | TypeScript estrito; `any` só com justificativa; lint e formatação automáticos na CI; nomes claros; código em inglês; interface e documentação em pt-BR | `tsconfig.base.json` estrito. `typescript-eslint` `strictTypeChecked`. Prettier com `format:check` na CI (R18). Identificadores, comentários técnicos e commits em inglês (os contratos em `.ts` já seguem isso). Textos da interface em pt-BR, centralizados em `apps/web/src/i18n/pt-BR.ts`. Documentação em pt-BR. | ✅ | ✅ |

**Restrições Técnicas da constituição**: a stack está definida neste plano. Nenhuma escolha entra em tensão com os princípios: TypeScript estrito, GSAP para feedback, servidor autoritativo com votos ocultos, dados efêmeros e dependências mínimas. **Fluxo**: este plano requer revisão humana antes de `/speckit-tasks`.

**Reavaliação pós-design**: o design (contratos, modelo de dados, quickstart) não introduziu dependências nem camadas além das listadas na pré-checagem. Ele concretizou três pontos que a constituição exige do plano:
- a forma de medir a latência (R10);
- o período de inatividade (12 h);
- a ordem "testes antes de implementação" para as regras de negócio, que será refletida em `tasks.md`.

Não há violações.

## Estrutura do Projeto

### Documentação (desta funcionalidade)

```text
specs/001-planning-poker-mvp/
├── spec.md              # Especificação (/speckit-specify + /speckit-clarify)
├── plan.md              # Este arquivo (/speckit-plan)
├── research.md          # Fase 0
├── data-model.md        # Fase 1
├── quickstart.md        # Fase 1
├── contracts/
│   ├── socket-events.md # Fase 1: regras e tabelas do protocolo
│   └── socket-events.ts # Fase 1: tipos do protocolo (fonte da verdade)
├── checklists/
│   └── requirements.md
└── tasks.md             # Fase 2 (/speckit-tasks; NÃO criado por este comando)
```

### Código-fonte (raiz do repositório)

```text
package.json                 # workspaces: packages/*, apps/*; scripts da raiz
tsconfig.base.json           # opções estritas compartilhadas
tsconfig.json                # solução: project references para os tsconfig.build.json de domain e server
eslint.config.js             # flat config (typescript-eslint, react, react-hooks, jsx-a11y, prettier); react/jsx-no-literals em apps/web
.prettierrc.json
.gitattributes               # eol=lf, para o format:check não quebrar com core.autocrlf no Windows
playwright.config.ts         # projetos chromium e mobile-360; webServer = npm start (env ROOM_CREATE_PER_MINUTE_PER_IP alto)
.github/workflows/ci.yml     # format:check → lint → typecheck → test → build → e2e

packages/domain/             # regras puras, sem dependências de runtime
├── package.json             # exports com a condição "source" (src/) e dist/ para o servidor
├── tsconfig.json            # typecheck e lint de src/ e test/ (sem emissão)
├── tsconfig.build.json      # build composite de src/ para dist/ (tsc -b)
├── src/
│   ├── index.ts
│   ├── protocol.ts          # ← contracts/socket-events.ts
│   ├── cards.ts             # DECK, isCard, isNumericCard
│   ├── validation.ts        # nome, história, link http(s)
│   ├── round-result.ts      # computeRoundResult (média, distribuição, consenso, sugestão)
│   ├── room.ts              # tipos Room/Participant/Story/Round, createRoom
│   ├── commands.ts          # applyCommand(room, actorId, command, now), guardas e commit(room, now)
│   ├── presence.ts          # join/connect/disconnect, reentrada (FR-030, FR-031)
│   ├── stories.ts           # getStoryDetails (consulta pura para story:get)
│   ├── sweep.ts             # sweep(room, now, { graceMs, idleTtlMs }): tolerância, transferência, expiração
│   ├── view.ts              # toRoomView (filtragem por destinatário)
│   └── summary.ts           # resumo e formatSummaryText
└── test/                    # um ou mais arquivos de teste por módulo ou regra (TDD): cards, validation, room,
                             # commands (guardas), presence, stories, votes, view, round-result, reveal,
                             # round-reset, summary, session, sweep

apps/server/
├── package.json
├── tsconfig.json            # typecheck e lint de src/ e test/ (sem emissão), domínio pela condição "source"
├── tsconfig.build.json      # build composite de src/ para dist/, referenciando o build do domínio
├── src/
│   ├── main.ts              # lê env, monta dependências reais, inicia
│   ├── app.ts               # createApp({ clock, scheduler, ids, logger, config }) → http + io
│   ├── config.ts            # limites e tempos (R15); env PORT, DISCONNECT_GRACE_MS, ROOM_IDLE_TTL_MS, ROOM_CREATE_PER_MINUTE_PER_IP
│   ├── clock.ts             # Clock, Scheduler, SystemClock
│   ├── ids.ts               # IdGenerator (randomBytes, randomUUID)
│   ├── room-registry.ts     # Map<RoomId, Room>, índice de sockets, varredor
│   ├── socket-handlers.ts   # valida payload → applyCommand → ack → broadcast
│   ├── broadcast.ts         # room:state por socket e room:event
│   ├── rate-limit.ts        # balde de tokens por socket e por IP
│   ├── static.ts            # sirv + cabeçalhos de segurança + /healthz
│   └── logger.ts            # JSON sem dados pessoais
└── test/
    ├── support/             # ManualClock, helpers de cliente socket.io, seedWorstCaseRoom
    ├── create-join.test.ts
    ├── vote-secrecy.test.ts
    ├── reveal-flow.test.ts
    ├── round-flow.test.ts
    ├── session-end.test.ts
    ├── worst-case-snapshot.test.ts
    ├── rate-limit.test.ts
    ├── http.test.ts
    ├── reconnect.test.ts
    ├── facilitator-transfer.test.ts
    ├── expiration.test.ts
    ├── logging.test.ts
    └── latency.test.ts      # 30 clientes, p95 < 300 ms por ação (votar, entrar, avançar, revelar/reiniciar); inclui pior caso (30 participantes, 50 histórias com descrição de 2.000 caracteres)

apps/web/
├── package.json
├── index.html
├── public/fonts/            # Montserrat WOFF2 (latin, latin-ext) + OFL.txt (R20)
├── vite.config.ts           # proxy /socket.io → :3000 (ws)
└── src/
    ├── main.tsx
    ├── App.tsx              # useRoute: "/" | "/r/:roomId"
    ├── i18n/pt-BR.ts        # textos da interface e mensagens de ErrorCode
    ├── realtime/
    │   ├── socket.ts        # socket tipado (protocol.ts)
    │   ├── room-store.ts    # snapshot + versão + estado da conexão (useSyncExternalStore)
    │   └── identity.ts      # token no localStorage por sala
    ├── pages/
    │   ├── HomePage.tsx     # criar sala
    │   └── RoomPage.tsx     # peek → nome → sala | somente leitura | expirada
    ├── components/
    │   ├── ConnectionIndicator.tsx
    │   ├── ParticipantList.tsx
    │   ├── StoryPanel.tsx / StoryForm.tsx / StoryQueue.tsx  # editar pendente: busca detalhes com story:get
    │   ├── Deck.tsx         # fieldset + radios
    │   ├── RevealedCards.tsx# animação de virar (GSAP)
    │   ├── RoundResult.tsx  # média, distribuição, consenso
    │   ├── FacilitatorControls.tsx
    │   ├── FinalizeDialog.tsx
    │   ├── Summary.tsx
    │   └── LiveAnnouncer.tsx# role="status"
    ├── animation/
    │   └── motion.ts        # helpers gsap.matchMedia (reduced motion)
    └── styles/              # tokens.css (cores AA, @font-face da Montserrat) + *.module.css

e2e/
├── tsconfig.json            # tipos dos E2E e dos configs da raiz (playwright, vitest)
├── voting.spec.ts  reveal.spec.ts  flow.spec.ts  summary.spec.ts
├── reconnect.spec.ts  a11y.spec.ts  latency.spec.ts
└── support/                 # fixtures de múltiplos contextos
```

**Decisão de estrutura**: são três workspaces (`packages/domain`, `apps/server`, `apps/web`), conforme pedido pelo time, e os E2E ficam na raiz porque exercitam front e servidor juntos. O `packages/domain` não tem dependências de runtime e é consumido pelo servidor (compilado com `tsc -b`) e pela web (fonte TypeScript, via Vite). Os tipos do protocolo ficam nele para que cliente e servidor compartilhem um único contrato.

## Riscos e Mitigações

| Risco | Impacto | Mitigação |
|---|---|---|
| Reinício ou deploy do servidor apaga as salas em memória | Cerimônia em andamento é perdida | Aceito no MVP. O cliente mostra "sala expirada" com a opção de criar outra. Publicações devem ser feitas fora do horário de cerimônias. Persistência fica como evolução futura. |
| Hospedagem com várias instâncias por engano | Estado dividido; votos e presença inconsistentes | Documentar "1 instância" no deploy. O `/healthz` expõe `instanceId` para diagnóstico. |
| Latência E2E na CI acima da meta por máquina lenta | Teste instável (*flaky*) | Medir o p95 com 50 amostras e aquecimento de 5 iterações descartadas. Publicar os números no relatório. Investigar antes de relaxar a meta, e nunca relaxá-la sem emenda. |
| Proxy ou rede corporativa bloqueia WebSocket | Conexão lenta ou instável | O fallback de long-polling do Socket.IO fica ativo por padrão. |
| `pingTimeout` de 5 s pode gerar falsas quedas em redes móveis lentas | Indicador pisca "Reconectando…" | Aceito no MVP, porque a reconexão restaura nome, papel e voto. Revisitar se aparecerem falsas quedas nos testes com celular (T135). |

## Acompanhamento de Complexidade

> A constituição (Princípio I) exige justificar **toda** dependência nova e toda complexidade além do mínimo. Não há violações dos princípios; as tabelas abaixo registram as justificativas exigidas.

### Estrutura

| Complexidade | Por que é necessária | Alternativa mais simples rejeitada porque |
|---|---|---|
| 3 workspaces (domain, server, web) | O domínio precisa ser testável isoladamente e compartilhado por servidor e web (tipos do protocolo, validações reaproveitadas no formulário) | Um pacote único misturaria código de servidor e de navegador num só build, e nada impediria o domínio de importar rede ou UI. Pastas com regra de lint seriam mais frágeis que a fronteira de pacote. |
| Varredor periódico com `Clock`/`Scheduler` injetáveis | Tolerância de 2 min, transferência de facilitador e expiração de 12 h precisam ser testadas sem esperar o tempo real (Princípio II) | `setTimeout` por participante, com `Date.now()` direto: mais timers para cancelar e testes dependentes de relógio real. |
| Snapshot filtrado por destinatário | Garante o sigilo do voto por construção (FR-013) e simplifica a reconexão | Patches incrementais: mais tipos de mensagem, reordenação e ressincronização (R2). |

### Dependências de runtime

| Dependência | Onde | Por que é necessária | Alternativa mais simples rejeitada porque |
|---|---|---|---|
| `socket.io` | server | Tempo real com rooms, acks, heartbeat, fallback de long-polling e eventos tipados | `ws` puro: exigiria implementar reconexão, heartbeat, acks e fallback à mão (R3). |
| `socket.io-client` | web (e testes do server) | Contraparte do servidor, com reconexão automática com backoff | `WebSocket` nativo: mesmas lacunas do `ws`, e incompatível com o protocolo do Socket.IO. |
| `sirv` | server | Servir `apps/web/dist` com MIME, ETag, cache e proteção contra *path traversal* | Express: framework inteiro para estáticos. Servidor escrito à mão: risco de segurança maior que a dependência (R14). |
| `react`, `react-dom` | web | Interface declarativa com estado reativo, pedida pelo time | JS puro: o volume de atualizações em tempo real e de componentes acessíveis tornaria o código maior e mais frágil. |
| `gsap` | web | Exigido pelo Princípio V para animações de feedback | CSS ou Web Animations: vetado pela constituição para animações de feedback. |
| `@gsap/react` | web | `useGSAP` faz o *cleanup* automático do contexto e do `matchMedia` ao desmontar (Princípio V) | `useLayoutEffect` + `gsap.context()` à mão: reimplementa o hook oficial, com risco de vazar timelines. |
| Montserrat (arquivos WOFF2, SIL OFL 1.1) | web (`public/fonts/`) | Padrão tipográfico do time, servido da mesma origem, sem pacote npm ([R20](./research.md#r20-tipografia-montserrat-hospedada-localmente)) | Google Fonts por CDN: abriria a CSP a terceiros e enviaria o IP dos visitantes ao Google (Princípio VI). `@fontsource/montserrat`: pacote npm só para quatro arquivos estáticos. |

**Dependências avaliadas e não adotadas**: `nanoid` (o `node:crypto` basta, R4), `zod` (validação à mão, R9), `express` (R14), `react-router` e libs de estado (R13), `pino` (R16), `concurrently` (dois terminais em desenvolvimento), `@testing-library/react` + `jsdom` (a UI é coberta por E2E, e as regras ficam no domínio).

### Dependências de desenvolvimento

| Dependência | Por que é necessária | Alternativa mais simples rejeitada porque |
|---|---|---|
| `typescript` | Princípio VII (TypeScript estrito) e `tsc -b` para domain e server | — (exigida pela constituição) |
| `@types/node`, `@types/react`, `@types/react-dom` | Tipos para o modo estrito sem `any` | Declarações à mão: trabalhoso e propenso a erro. |
| `vite`, `@vitejs/plugin-react` | Build e dev server do front com HMR e proxy de WebSocket, pedidos pelo time | `tsc` + bundler manual: sem HMR e com mais configuração. |
| `tsx` | Rodar o servidor TypeScript em modo watch no desenvolvimento | *Type stripping* nativo do Node: ainda não é confiável com workspaces sob `node_modules` (R17). `tsc -w` + `node --watch`: dois processos e mais lento. |
| `vitest` | Testes de domínio (TDD) e de integração do servidor, com TS nativo e a mesma configuração do Vite | `node:test`: sem integração com TS e Vite, e com menos recursos de *watch* para TDD. |
| `@playwright/test` | E2E com múltiplos contextos, `setOffline`, emulação mobile e `reducedMotion` (Princípios II, III e IV) | Cypress: não tem múltiplos contextos de navegador num mesmo teste, que é essencial aqui. |
| `@axe-core/playwright` | Verificação automatizada de WCAG 2.2 AA exigida pelo Princípio IV | Auditoria manual: não é automatizável na CI. |
| `eslint` (v9), `@eslint/js` (v9), `typescript-eslint` | Lint automático e regras estritas de TS (Princípio VII). A v9 fica até o `eslint-plugin-jsx-a11y` aceitar a v10 ([R18](./research.md#r18-qualidade-e-ci)) | Só `tsc`: não pega padrões perigosos (promises soltas, `any` implícito em APIs). |
| `eslint-plugin-react` | Regra `react/jsx-no-literals` em `apps/web`, que garante que os textos da interface venham de `i18n/pt-BR.ts` (FR-041, Princípio VII) | Revisão manual: não pega texto solto em JSX de forma confiável; regra própria com `no-restricted-syntax`: seletores frágeis para todos os casos de texto em JSX. |
| `eslint-plugin-react-hooks` | Evita bugs de dependências de hooks, inclusive no `useGSAP` | Revisão manual: pouco confiável. |
| `eslint-plugin-jsx-a11y` | Pega erros de acessibilidade estáticos antes do E2E (Princípio IV) | Só o axe: detecta mais tarde e não cobre todos os estados. |
| `prettier`, `eslint-config-prettier` | Formatação automática verificada na CI, sem conflito com o ESLint (Princípio VII) | Regras de estilo do ESLint: mais lentas e configuração maior. |

## Próximos Passos

1. Revisão humana deste plano (fluxo da constituição).
2. `/speckit-tasks` para gerar `tasks.md`, com as tarefas de teste do domínio **antes** das de implementação correspondentes (Princípio II).
3. `/speckit-analyze` antes de `/speckit-implement`.
