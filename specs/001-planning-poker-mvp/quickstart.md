# Quickstart: validar o Planning Poker (MVP)

**Funcionalidade**: [spec.md](./spec.md) | **Plano**: [plan.md](./plan.md) | **Contratos**: [contracts/socket-events.md](./contracts/socket-events.md)

Este é um guia de execução e validação: como subir o app e provar, de ponta a ponta, que a funcionalidade atende à spec. Os detalhes de implementação ficam em `tasks.md`.

## Pré-requisitos

- Node.js 24 LTS e npm 10 ou mais recente.
- Navegadores do Playwright: `npx playwright install --with-deps chromium`.
- Portas livres: 3000 (servidor) e 5173 (Vite, só em desenvolvimento).

## Instalação

```bash
npm ci
```

## Scripts da raiz (esperados)

| Script | O que faz |
|---|---|
| `npm run dev:server` | Servidor em modo watch, porta 3000. |
| `npm run dev:web` | Vite em 5173, com proxy de `/socket.io` para 3000. |
| `npm run build` | `tsc -b` (domain e server) e `vite build` (web). |
| `npm start` | Servidor de produção, que serve `apps/web/dist` e o Socket.IO na porta `PORT` (padrão 3000). |
| `npm run lint` / `npm run format:check` / `npm run typecheck` | Qualidade (Princípio VII). |
| `npm test` | Vitest de `packages/domain` e `apps/server`. |
| `npm run test:e2e` | Playwright, que sobe o build de produção automaticamente via `webServer`, na porta 3000 ou na indicada em `E2E_PORT` (útil quando a 3000 está ocupada na máquina local). Se o `setOffline` não derrubar o socket (ver V5), o `webServer` passa a usar `npm run build:e2e` (`vite build --mode e2e`). |

## Rodar em desenvolvimento

Em dois terminais:

```bash
npm run dev:server
npm run dev:web
```

Abra `http://localhost:5173`.

## Rodar como em produção

```bash
npm run build
PORT=3000 npm start
```

Abra `http://localhost:3000`. `GET /healthz` deve responder `200`.

Variáveis aceitas (com valores padrão): `PORT=3000`, `ROOM_IDLE_TTL_MS=43200000` (12 h), `DISCONNECT_GRACE_MS=120000` (2 min) e `ROOM_CREATE_PER_MINUTE_PER_IP=10`. Os dois tempos só devem ser alterados em testes manuais. O limite de criação só é elevado pela suíte E2E (no `webServer` do `playwright.config.ts`), que cria dezenas de salas a partir de `127.0.0.1`; em produção, fica no padrão.

---

## Cenários de validação

Cada cenário indica a história e os requisitos da spec que cobre, e qual teste automatizado o reproduz. Para validar à mão, use uma janela normal e outra anônima (ou outro navegador), para ter identidades diferentes.

### V1. Criar, entrar e votar às cegas (História 1; FR-001 a FR-013)

1. Janela A: em `/`, informe "Ana" e crie a sala. Você é levado a `/r/<id>`, e o `id` tem 22 caracteres. Copie o link pelo botão.
2. Janela B: abra o link, informe "Beto" e entre. As duas janelas mostram Ana (facilitadora) e Beto.
3. A: cadastre "Login com e-mail". A história aparece como atual nas duas janelas.
4. B: escolha a carta 5. Em A, Beto aparece como "já votou", **sem valor**.
5. No DevTools de A, aba Network, frames do WebSocket: nenhum frame contém `"card":5` antes da revelação.
6. B: troque para 8 e depois use "Retirar voto". O indicador em A acompanha.

**Esperado**: tudo acima, com cada atualização aparecendo sem recarregar a página.
**Automatizado**: `e2e/voting.spec.ts`, `apps/server/test/vote-secrecy.test.ts` e `packages/domain/test/view.test.ts`.

### V2. Revelação e resultado (História 2; FR-015 a FR-021)

1. Com Ana, Beto e uma terceira janela, C ("Caio"), vote 3, 5 e 5. Uma quarta janela, D, vota `?`.
2. Antes do primeiro voto, "Revelar" fica desabilitado para Ana.
3. Ana revela. Todas as janelas mostram as cartas virando, média **4,3**, distribuição 3→1, 5→2, ?→1 e "Sem consenso".
4. Reinicie e vote 8, 8, 8 e ☕. Ao revelar, aparece "Consenso em 8", com destaque.
5. Depois de revelar, tentar escolher uma carta não tem efeito: as cartas ficam desabilitadas.

**Automatizado**: `packages/domain/test/round-result.test.ts` (a tabela de [data-model](./data-model.md#revealedround-e-roundresult-resultado-da-rodada)) e `e2e/reveal.spec.ts`.

### V3. Rodadas, estimativa final e avanço (História 3; FR-022 a FR-026)

1. Cadastre de antemão 3 histórias.
2. Revele com consenso em 5. "Registrar estimativa" já vem com 5 sugerido; confirme. A próxima história pendente vira a atual.
3. Na segunda, revele com 5 e 8. A sugestão é 8 (empate → maior). Escolha 5 e registre.
4. Na terceira, vote só `?` e `☕` e revele. Não há sugestão. Pule a história, que fica "sem estimativa".
5. Sem pendentes, a interface convida a cadastrar outra história ou encerrar.

**Automatizado**: `packages/domain/test/stories.test.ts` e `e2e/flow.spec.ts`.

### V4. Resumo e encerramento (História 4; FR-027, FR-028, FR-028a)

1. Abra o resumo parcial durante a sessão.
2. Ana encerra a sessão, e há um pedido de confirmação. Todas as janelas mostram o resumo com o total (5 + 5 = 10) e a sala fica somente leitura.
3. "Copiar resumo" coloca texto simples na área de transferência.
4. Abra o link numa janela nova: o resumo aparece sem pedir nome.

**Automatizado**: `e2e/summary.spec.ts`.

### V5. Conexão resiliente e transferência do facilitador (História 5; FR-029 a FR-033, FR-032a)

1. B vota 5. No DevTools de B, coloque Network em "Offline": o indicador de B passa a "reconectando" e, cerca de 30 s depois da detecção (até ~45 s após a queda), a "desconectado". O indicador usa só o estado do socket, então mostra "reconectando" mesmo com o navegador offline. Em A, Beto aparece como desconectado.
2. Volte B para "Online" em menos de 2 min, antes ou depois dos 30 s: B reaparece com o voto 5 mantido em até 5 s, e o indicador volta sozinho a "conectado".
3. Feche a janela B e reabra o link no mesmo navegador: Beto volta sem digitar o nome.
4. Para validar a transferência à mão sem esperar 2 min, suba o servidor com `DISCONNECT_GRACE_MS=10000`. Deixe Ana offline por mais de 10 s: Beto (o conectado mais antigo) vira facilitador, e todos veem e ouvem o anúncio. Quando Ana volta, entra como participante.

**Automatizado**: `apps/server/test/reconnect.test.ts` e `apps/server/test/facilitator-transfer.test.ts` (com `ManualClock`), `packages/domain/test/sweep.test.ts` e `e2e/reconnect.spec.ts` (com `context.setOffline`). O primeiro teste desse arquivo confirma que o `setOffline` derruba o socket já aberto. Se não derrubar, os testes usam o fallback `window.__socket.io.engine.close()`, exposto só no build `vite build --mode e2e` e nunca em produção ([research R11](./research.md#r11-estado-da-conexão-no-cliente-fr-033)). Com o heartbeat de 10 s + 5 s ([R3](./research.md#r3-rooms-do-socketio-e-transporte)), a queda é detectada em até 15 s; "desconectado" aparece 30 s depois da detecção.

### V6. Celular, teclado, leitor de tela e movimento reduzido (História 6; FR-034 a FR-038)

1. DevTools com dispositivo de 360 px: nenhuma tela tem rolagem horizontal.
2. Sem mouse: Tab até o baralho, setas para escolher a carta, Espaço para selecionar. O facilitador alcança todas as ações por teclado, com o foco sempre visível.
3. Com NVDA (Windows) ou VoiceOver (macOS/iOS), ouvem-se os anúncios de entrada, revelação, consenso e conexão.
4. Com `prefers-reduced-motion: reduce` (emulado no DevTools, em Rendering), a revelação acontece sem giro, só com uma transição de opacidade.

**Automatizado**: `e2e/a11y.spec.ts`, que roda `@axe-core/playwright` com as tags `wcag2a`, `wcag2aa`, `wcag21aa` e `wcag22aa` em cada tela da jornada, nos projetos `chromium` e `mobile-360`, e também com `page.emulateMedia({ reducedMotion: "reduce" })`. O critério é zero violações (SC-008).

### V7. Latência (Princípio III; SC-003, SC-007)

```bash
npm test -- latency          # servidor: 30 clientes; votar, entrar, avançar, revelar/reiniciar; p95 < 300 ms; inclui o pior caso
npm run test:e2e -- latency  # navegador: 2 contextos, 50 iterações, p95 < 300 ms
```

O teste do servidor tem dois cenários:
- **típico**: 30 clientes, sala com poucas histórias curtas; 100 ações de votar/retirar, 20 entradas e 20 avanços (`story:skip`), todas sequenciais;
- **pior caso**: 30 participantes e 50 histórias com título de 200 caracteres, descrição de 2.000 e link de 2.000, com a história atual completa e rodada revelada; 100 ações alternando reiniciar e revelar. É o maior snapshot permitido, cerca de 40 KB ([research R15](./research.md#r15-limites-e-proteção-contra-abuso)). O teste também verifica que a lista `stories` do snapshot não traz `description` nem `link`.

**Esperado**: os dois testes imprimem p50, p95 e o máximo de cada ação e cenário, e passam com p95 abaixo de 300 ms em todos. O método está em [research R10](./research.md#r10-medição-de-latência-princípio-iii-sc-003-e-sc-007).

### V8. Privacidade e expiração (Princípio VI; FR-039, FR-040)

1. Rode a jornada V1–V4 e procure na saída do servidor os nomes "Ana" e "Beto", e o texto `"card"`: nada deve ser encontrado. O teste automatizado é `apps/server/test/logging.test.ts`.
2. Suba com `ROOM_IDLE_TTL_MS=15000`, crie uma sala e espere 15 s sem atividade: o link passa a mostrar "sala expirada".
3. Links de sala inválidos ou inexistentes mostram "sala não existe ou expirou", com a opção de criar outra.
4. Cadastrar uma história com o link `javascript:alert(1)` é recusado com mensagem clara.

## Registro da validação manual

**Validação de 2026-11-29 (T135)**, feita num celular real. O modelo e o navegador não foram registrados.

| Item | Resultado |
|---|---|
| Cenários V1–V8 | Os oito passaram. |
| **SC-001**: criar a sala e copiar o link, a partir da página inicial (meta: < 30 s) | cerca de 20 s ✅ |
| **SC-002**: entrar pelo link informando só o nome (meta: < 15 s) | cerca de 10 s ✅ |

Os tempos são aproximados: foram estimados por quem fez o teste, não medidos com cronômetro.

## Checklist rápido antes de abrir PR

- [ ] `npm run format:check && npm run lint && npm run typecheck` passam.
- [ ] `npm test` passa, com os testes de domínio escritos antes da implementação.
- [ ] `npm run test:e2e` passa, incluindo a11y e latência.
- [ ] Os cenários V1–V8 foram verificados à mão pelo menos uma vez num celular real.
