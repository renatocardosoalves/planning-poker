# Modelo de Dados (Fase 1): Planning Poker em Tempo Real (MVP)

**Funcionalidade**: [spec.md](./spec.md) | **Plano**: [plan.md](./plan.md) | **Pesquisa**: [research.md](./research.md)

Todo o estado fica **em memória** no servidor, sem banco de dados. As estruturas abaixo são os tipos de `packages/domain`. São dados imutáveis: cada comando gera um novo objeto `Room`. Os tipos enviados pela rede (visões filtradas) estão em [contracts/](./contracts/).

Convenções:
- **Tempo** é `number` em epoch ms, sempre recebido como parâmetro `now`.
- **IDs** são `string` gerados pelo servidor ([research R4](./research.md#r4-identificadores-com-entropia-suficiente)).
- Os identificadores no código ficam em inglês (Princípio VII).

---

## Card (Carta)

```ts
type NumericCard = 0 | 1 | 2 | 3 | 5 | 8 | 13 | 21;
type Card = NumericCard | "?" | "☕";
const DECK: readonly Card[] = [0, 1, 2, 3, 5, 8, 13, 21, "?", "☕"];
```

- O baralho é fixo (FR-011). `isCard(x)` valida o que chega pela rede.
- `isNumericCard(c)` separa as cartas que entram em média e consenso.

## Room (Sala)

| Campo | Tipo | Regras |
|---|---|---|
| `id` | `string` | 22 caracteres base64url, 128 bits (FR-002). É imutável e é a chave do link `/r/<id>`. |
| `createdAt` | `number` | |
| `lastActivityAt` | `number` | Atualizado em todo comando aceito, entrada ou reconexão ([R6](./research.md#r6-relógio-injetável-tolerância-de-2-minutos-e-expiração-de-12-horas)). |
| `session` | `"active" \| "ended"` | `ended` é irreversível (FR-028a). |
| `facilitatorId` | `string \| null` | Aponta para um `Participant` da lista; `null` só quando o papel está vago (FR-032a). |
| `participants` | `Participant[]` | Lista de presentes, com até 30 pessoas (FR-007). |
| `formerMembers` | `Map<token, FormerMember>` | Quem saiu da lista, para a reentrada automática (FR-031). |
| `nextJoinSeq` | `number` | Contador para `joinSeq` ([R7](./research.md#r7-participante-conectado-há-mais-tempo-fr-032a)). |
| `stories` | `Story[]` | Em ordem de cadastro, com até 50 ([R15](./research.md#r15-limites-e-proteção-contra-abuso)). |
| `currentStoryId` | `string \| null` | No máximo uma história atual (FR-010). |
| `round` | `Round \| null` | Rodada da história atual; `null` quando não há história atual. |
| `version` | `number` | Incrementado a cada mudança visível; vai em cada snapshot. |

**Invariantes**:
- Se `facilitatorId !== null`, ele aponta para um participante da lista.
- `currentStoryId !== null` ⇔ `round !== null`, e a história atual tem `status === "current"`.
- Existe no máximo uma história com `status === "current"`.
- Os nomes na lista são únicos, sem diferenciar maiúsculas e minúsculas (FR-004).
- Com `session === "ended"`, nenhum comando de escrita é aceito.

## Participant (Participante)

| Campo | Tipo | Regras |
|---|---|---|
| `id` | `string` | UUID, público dentro da sala (aparece nas visões). |
| `token` | `string` | 256 bits, **secreto**. Nunca aparece em visões nem em logs. |
| `displayName` | `string` | De 1 a 30 caracteres depois de aparar os espaços (FR-003). |
| `joinSeq` | `number` | Ordem de entrada na lista; define o sucessor do facilitador. |
| `connectionCount` | `number` | Sockets ativos dessa identidade (várias abas). Conectado ⇔ `> 0`. |
| `disconnectedAt` | `number \| null` | Preenchido quando `connectionCount` chega a 0 e limpo na reconexão. |

O papel é derivado: a pessoa é facilitadora se `room.facilitatorId === participant.id`. Assim fica impossível ter dois facilitadores.

**Ciclo de vida**:

```text
                 join (nome válido e livre)
   (inexistente) ─────────────────────────▶ CONECTADO ◀────────┐
                                              │                │ reconectar (mesmo token)
                         último socket caiu   │                │
                                              ▼                │
                                         DESCONECTADO ─────────┘
                                              │
                       sweep: now - disconnectedAt ≥ 120 s
                                              ▼
                         REMOVIDO (vira FormerMember; voto oculto descartado;
                                   se era facilitador → transferência)
                                              │
                 join com o mesmo token: nome livre → CONECTADO (novo joinSeq, papel participante)
                                         nome em uso → NAME_TAKEN, pede outro nome
```

## FormerMember (Ex-participante)

| Campo | Tipo | Regras |
|---|---|---|
| `lastDisplayName` | `string` | Usado para a reentrada automática se estiver livre (FR-031). |

Fica guardado por token enquanto a sala existir e é descartado junto com ela. Não guarda papel nem voto.

## Story (História)

| Campo | Tipo | Regras |
|---|---|---|
| `id` | `string` | UUID. |
| `title` | `string` | Obrigatório, de 1 a 200 caracteres (FR-008). |
| `description` | `string \| null` | Até 2.000 caracteres. |
| `link` | `string \| null` | URL absoluta `http:`/`https:` de até 2.000 caracteres; caso contrário, `INVALID_LINK`. |
| `status` | `"pending" \| "current" \| "estimated" \| "skipped"` | |
| `finalEstimate` | `NumericCard \| null` | Preenchido só quando o status é `estimated`. |

**Transições**:

```text
 pending ──(vira atual: é a primeira pendente quando não há atual)──▶ current
 current ──story:finalize(valor) [rodada revelada]──────────────────▶ estimated
 current ──story:skip──────────────────────────────────────────────▶ skipped
 pending ──story:update / story:remove──▶ pending / (removida)
 estimated, skipped: estados finais (não podem ser editadas nem removidas)
```

- **Avanço automático** (FR-025): depois de `finalize` ou `skip`, a primeira história `pending` em ordem de cadastro vira `current`, com uma rodada nova. Se não houver nenhuma, `currentStoryId = null` e a interface do facilitador convida a cadastrar outra história ou encerrar a sessão.
- **Cadastro sem atual**: se não há história atual, a história recém-cadastrada vira `current` imediatamente (cenário 3 da História 1).
- A história `current` pode ter título, descrição e link editados (para corrigir erros), mas não pode ser removida; para tirá-la da vez, use `skip`.

## Round (Rodada)

| Campo | Tipo | Regras |
|---|---|---|
| `storyId` | `string` | História atual. |
| `number` | `number` | 1, 2, 3… e incrementa a cada `round:reset`. |
| `status` | `"voting" \| "revealed"` | |
| `votes` | `Map<participantId, Card>` | No máximo um voto por participante (FR-012). |
| `revealed` | `RevealedRound \| null` | Preenchido na revelação. |

**Transições**:

```text
 voting ──vote:cast / vote:retract──▶ voting           (só participantes da lista, FR-012)
 voting ──round:reveal [votes ≥ 1]──▶ revealed          (FR-015)
 revealed ──vote:*──▶ ✗ ROUND_REVEALED                  (FR-016)
 voting | revealed ──round:reset──▶ voting (number+1, votes vazio)   (FR-022)
```

- Quem entra durante `voting` pode votar. Quem entra durante `revealed` só vota na próxima rodada.
- Quando alguém é removido pela varredura, seu voto em `votes` é descartado se a rodada está em `voting`. Os votos já em `revealed` ficam (casos de borda da spec).

## RevealedRound e RoundResult (Resultado da rodada)

```ts
interface RevealedVote { participantId: string; displayName: string; card: Card }
interface RoundResult {
  average: number | null;            // FR-018: só votos numéricos; null se não houver nenhum
  distribution: { card: Card; count: number }[]; // FR-019: ordem do baralho, count > 0
  consensus: NumericCard | null;     // FR-020: ≥ 2 votos numéricos, todos iguais
  suggestedEstimate: NumericCard | null; // FR-023: consenso ou carta mais próxima da média (empate → maior); null sem numéricos
}
interface RevealedRound { votes: RevealedVote[]; result: RoundResult; revealedAt: number }
```

- O `displayName` é copiado na revelação, para que o resultado continue legível mesmo se a pessoa sair da lista.
- O cálculo é `computeRoundResult(cards: Card[]): RoundResult`, uma função pura e o principal alvo de TDD.
- **Sugestão com aritmética inteira**: sejam `n` o número de votos numéricos e `soma` a soma deles, ambos inteiros. Para cada carta numérica `c`, a distância é `|c × n − soma|`, um inteiro igual a `n × |c − média|`. A sugestão é a carta de menor distância, com empate indo para a maior. A `average` em ponto flutuante serve **só para exibição** e nunca entra na escolha da sugestão. Assim, empates como 3 e 5 (soma 8, n 2: distância 2 para ambas) são exatos.

**Casos de teste mínimos** (vindos da spec):

| Votos | Média | Distribuição | Consenso | Sugestão |
|---|---|---|---|---|
| 3, 5, 5, ? | 4,333… (exibe 4,3) | 3:1, 5:2, ?:1 | — | 5 |
| 8, 8, 8, ☕ | 8 | 8:3, ☕:1 | 8 | 8 |
| 5, 8 | 6,5 | 5:1, 8:1 | — | 8 (empate entre 5 e 8 → maior) |
| 5, ?, ? | 5 | 5:1, ?:2 | — (só 1 numérico) | 5 |
| ?, ☕ | — | ?:1, ☕:1 | — | — |
| 3, 5 | 4 | 3:1, 5:1 | — | 5 (empate entre 3 e 5 → maior) |
| 0, 0 | 0 | 0:2 | 0 | 0 |

## Resumo (derivado)

O resumo não é armazenado; ele é calculado a partir de `stories` em cada visão (FR-027):
- itens com `status ∈ {estimated, skipped}`, em ordem de cadastro, cada um com título e estimativa final ou "sem estimativa";
- `total`, a soma de `finalEstimate` das histórias estimadas.

`formatSummaryText(summary)` gera o texto simples para copiar (FR-028).

## Comandos do domínio

`applyCommand(room, actorId, command, now)` recebe o ator, identificado pelo `participantId`. Todo comando aceito passa por `commit(room, now)`, que incrementa `version` e grava `lastActivityAt = now`; um comando recusado não altera a sala. Ele devolve `{ ok: true, room, events }` ou um `DomainError` (`{ ok: false, error }`), com o mesmo discriminante `ok` dos acks do protocolo.

O tipo `Command` cobre só os 10 comandos de participante da tabela abaixo (de `story:add` a `session:end`). A fábrica `createRoom` (em `room.ts`) e as funções de presença `join`, `connect` e `disconnect` (em `presence.ts`) ficam fora do `applyCommand`: elas criam ou mudam a presença de alguém, e não executam uma ação de um participante que já está na sala.

| Comando | Quem pode | Pré-condições principais | Erros |
|---|---|---|---|
| `createRoom` (fábrica) | qualquer um | nome válido | `INVALID_NAME` |
| `join` | qualquer um | sessão `active`; nome válido e livre; menos de 30 na lista | `INVALID_NAME`, `NAME_TAKEN`, `ROOM_FULL`, `SESSION_ENDED` |
| `connect` / `disconnect` | servidor | participante existe | — |
| `story:add` | facilitador | título e link válidos; menos de 50 histórias | `NOT_FACILITATOR`, `INVALID_STORY`, `INVALID_LINK`, `STORY_LIMIT` |
| `story:update` | facilitador | história existe e está `pending` ou `current` | `STORY_NOT_FOUND`, `STORY_NOT_EDITABLE` |
| `story:remove` | facilitador | história existe e está `pending` (a atual não pode ser removida, só pulada; FR-009) | `STORY_NOT_FOUND`, `STORY_NOT_EDITABLE` |
| `vote:cast` | qualquer participante | rodada `voting`; carta válida | `NO_CURRENT_STORY`, `ROUND_REVEALED`, `INVALID_CARD` |
| `vote:retract` | qualquer participante | existe história atual; rodada `voting` | `NO_CURRENT_STORY`, `ROUND_REVEALED` |
| `round:reveal` | facilitador | rodada `voting` com ≥ 1 voto | `NO_VOTES`, `ROUND_REVEALED` |
| `round:reset` | facilitador | existe história atual | `NO_CURRENT_STORY` |
| `story:finalize` | facilitador | rodada `revealed`; valor é carta numérica | `ROUND_NOT_REVEALED`, `INVALID_ESTIMATE` |
| `story:skip` | facilitador | existe história atual | `NO_CURRENT_STORY` |
| `session:end` | facilitador | sessão `active` | — |

Todos os comandos de escrita falham com `SESSION_ENDED` quando a sessão está encerrada (FR-028a). Todo comando de facilitador falha com `NOT_FACILITATOR` para os demais, inclusive enquanto o papel está vago (FR-014).

**`sweep(room, now, { graceMs, idleTtlMs })`** não é um comando de ator, mas também é uma função pura ([R6](./research.md#r6-relógio-injetável-tolerância-de-2-minutos-e-expiração-de-12-horas)). Ela remove os desconectados há 2 min ou mais, transfere o facilitador e devolve `{ room, events, expired: boolean }`.

**Atribuição de papel vago**: quando `facilitatorId === null`, o próximo `join` ou `connect` bem-sucedido torna aquela pessoa facilitadora e emite `facilitatorChanged`.

## Eventos de domínio

Os eventos são devolvidos por `applyCommand` e `sweep`. O servidor os repassa como `room:event` (ver [contracts](./contracts/socket-events.md)).

`participantJoined`, `participantLeft`, `participantReconnected`, `participantDisconnected`, `facilitatorChanged`, `storyStarted`, `votesRevealed` (com `consensus`), `roundReset`, `storyFinalized`, `storySkipped`, `sessionEnded`.

Nenhum evento carrega o valor de um voto antes da revelação. O `votesRevealed` não repete os votos, que só vão no snapshot.

## Visão filtrada (projeção para a rede)

`toRoomView(room, viewerId | null)` monta o `RoomView` definido em [contracts/socket-events.ts](./contracts/socket-events.ts). Regras de filtragem (FR-013, Princípio III):
- Com `round.status === "voting"`, cada participante tem apenas `hasVoted: boolean`, e o **próprio** voto do destinatário vai em `me.vote`. Nenhum outro valor é incluído.
- Com `round.status === "revealed"`, vão os `RevealedVote[]` e o `RoundResult`.
- `token`, `formerMembers`, `connectionCount` e `lastActivityAt` **nunca** saem do servidor.
- Com `viewerId === null` (visitante de sessão encerrada), `me` é `null`.
- **Histórias**: `stories` é a lista enxuta, só com `{ id, title, status, finalEstimate }`. A descrição e o link saem **apenas** em `currentStory` (`{ id, title, description, link }` da história atual, ou `null`). O `currentStoryId` do domínio não é repetido na visão, porque o id já vai em `currentStory`.
- **Detalhes sob demanda**: `getStoryDetails(room, actor, storyId)` é uma consulta pura, usada pelo evento `story:get`. Só o facilitador pode usá-la (`NOT_FACILITATOR`); a história precisa existir (`STORY_NOT_FOUND`); e a sessão precisa estar ativa (`SESSION_ENDED`). Ela devolve `{ id, title, description, link }` e não altera a sala.

Um teste com tabela de cenários garante, para cada participante `x` e em qualquer estado `voting`, que `toRoomView(room, x)` não tem `revealed` e que o único campo de voto presente é `me.vote`. A checagem é estrutural, campo a campo, e não busca texto no JSON: um valor como "5" pode aparecer legitimamente em outros campos.
