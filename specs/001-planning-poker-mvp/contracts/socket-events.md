# Contrato de Eventos Socket.IO

**Tipos**: [socket-events.ts](./socket-events.ts), a fonte da verdade. Na implementação, o arquivo vai para `packages/domain/src/protocol.ts`.
**Modelo de dados**: [../data-model.md](../data-model.md)

## Conexão

- **Endpoint**: mesma origem do front, caminho padrão `/socket.io`. Não há CORS.
- **Servidor**: `new Server<ClientToServerEvents, ServerToClientEvents, never, SocketData>(httpServer, { maxHttpBufferSize: 16_384, serveClient: false, pingInterval: 10_000, pingTimeout: 5_000 })`.
- **Cliente**: `io({ autoConnect: true })` tipado como `Socket<ServerToClientEvents, ClientToServerEvents>`. A reconexão automática padrão fica ligada.
- **Sala Socket.IO**: `room:<roomId>`. O socket entra nela quando `room:create` ou `room:join` dá certo. Cada socket está em no máximo uma sala do app.

## Regras gerais

1. **Toda requisição tem ack.** O cliente usa `socket.timeout(5000).emitWithAck(...)`. A resposta é `{ ok: true, ... }` ou `{ ok: false, error: ErrorCode }`, e o cliente traduz cada código numa mensagem em português.
2. **Servidor é a fonte da verdade** (Princípio III). Um comando aceito gera, nesta ordem:
   1. o ack para quem enviou;
   2. um `room:state` para **cada** socket da sala, com a visão filtrada para o destinatário;
   3. os `room:event` correspondentes, quando houver.
3. **Sigilo do voto** (FR-013): antes da revelação, nenhum `room:state` nem `room:event` contém o valor do voto de outra pessoa. O único voto presente é o do próprio destinatário, em `me.vote`.
4. **Versão**: o cliente descarta qualquer `room:state` com `version` menor ou igual à última aplicada.
5. **Comandos antes do `room:join`** (exceto `room:create` e `room:peek`) recebem `NOT_JOINED`.
6. **Validação**: payload malformado gera `INVALID_PAYLOAD`. Acima do limite por socket (20 eventos/s, pico de 40), a resposta é `RATE_LIMITED` ([research R15](../research.md#r15-limites-e-proteção-contra-abuso)).
7. **Sessão encerrada**: todo comando de escrita, e também a consulta `story:get`, recebe `SESSION_ENDED`.
8. **Snapshot enxuto**: a lista `stories` traz só `{ id, title, status, finalEstimate }`. A descrição e o link vão apenas em `currentStory`. Os detalhes de outra história são buscados sob demanda com `story:get`, que é uma consulta: não altera estado nem gera `room:state`.

## Cliente → servidor

| Evento | Payload | Ack de sucesso | Erros possíveis | Requisitos |
|---|---|---|---|---|
| `room:create` | `{ displayName }` | `{ roomId, token, view }` | `INVALID_NAME`, `SERVER_BUSY`, `RATE_LIMITED` | FR-001, FR-002 |
| `room:peek` | `{ roomId }` | `{ status: "open" \| "full" \| "ended" \| "not_found" }` | `INVALID_PAYLOAD` | casos de borda |
| `room:join` | `{ roomId, token?, displayName? }` | `{ token?, view }` | `ROOM_NOT_FOUND`, `ROOM_FULL`, `NAME_REQUIRED`, `INVALID_NAME`, `NAME_TAKEN` | FR-003, FR-004, FR-030, FR-031 |
| `story:add` | `{ title, description?, link? }` | `{ storyId }` | `NOT_FACILITATOR`, `INVALID_STORY`, `INVALID_LINK`, `STORY_LIMIT` | FR-008, FR-009 |
| `story:update` | `{ storyId, title, description?, link? }` | `{}` | `STORY_NOT_FOUND`, `STORY_NOT_EDITABLE`, `INVALID_*` | FR-009 |
| `story:remove` | `{ storyId }` | `{}` | `STORY_NOT_FOUND`, `STORY_NOT_EDITABLE` | FR-009 |
| `story:get` | `{ storyId }` | `{ story: { id, title, description, link } }` | `NOT_FACILITATOR`, `STORY_NOT_FOUND`, `SESSION_ENDED` | FR-009 (consulta para edição; não gera `room:state`) |
| `vote:cast` | `{ card }` | `{}` | `NO_CURRENT_STORY`, `ROUND_REVEALED`, `INVALID_CARD` | FR-011, FR-012, FR-016 |
| `vote:retract` | `{}` | `{}` | `NO_CURRENT_STORY`, `ROUND_REVEALED` | FR-012 |
| `round:reveal` | `{}` | `{}` | `NOT_FACILITATOR`, `NO_CURRENT_STORY`, `NO_VOTES`, `ROUND_REVEALED` | FR-014, FR-015, FR-017 |
| `round:reset` | `{}` | `{}` | `NOT_FACILITATOR`, `NO_CURRENT_STORY` | FR-022 |
| `story:finalize` | `{ estimate: NumericCard }` | `{}` | `NOT_FACILITATOR`, `ROUND_NOT_REVEALED`, `INVALID_ESTIMATE` | FR-023, FR-025, FR-026 |
| `story:skip` | `{}` | `{}` | `NOT_FACILITATOR`, `NO_CURRENT_STORY` | FR-024, FR-025 |
| `session:end` | `{}` | `{}` | `NOT_FACILITATOR` | FR-027, FR-028a |

### Detalhes do `room:join`

O cliente chama `room:join` no primeiro acesso e **em toda reconexão**, no evento `connect` do socket.

| Situação no servidor | Resultado |
|---|---|
| Sessão encerrada | `ok` com `view` somente leitura (`me: null`), sem `token`. Nenhum participante é criado. |
| `token` de alguém que está na lista | Restaura nome, papel e voto; `connectionCount++`; emite `participantReconnected` se estava desconectado. |
| `token` de ex-participante e nome antigo livre | Reinsere como participante com novo `joinSeq`, sem voto anterior; emite `participantJoined`. |
| `token` de ex-participante e nome antigo em uso, sem `displayName` | `NAME_TAKEN`; o cliente mostra o formulário de nome e repete com `displayName` (mantendo o `token`). |
| Sem `token`, ou com `token` desconhecido, e sem `displayName` | `NAME_REQUIRED`. |
| Com `displayName` válido e livre | Cria o participante, gera um `token` novo e emite `participantJoined`. |
| Lista com 30 pessoas (sem ser reconexão de alguém da lista) | `ROOM_FULL`. |
| Papel de facilitador vago | Quem entrar ou reconectar vira facilitador; emite `facilitatorChanged`. |

## Servidor → cliente

| Evento | Payload | Quando |
|---|---|---|
| `room:state` | `RoomView` | Depois de cada mudança visível, para cada socket da sala, filtrado para ele. Também vai no ack do `room:join` e do `room:create`. |
| `room:event` | `RoomEvent` | Logo depois do `room:state` correspondente. Serve só para anúncios a leitores de tela (FR-036) e animações (Princípio V). |
| `room:expired` | — | A sala foi descartada por inatividade enquanto o socket estava conectado. O cliente apaga o token e mostra "sala expirada". |

### Mapeamento de eventos para anúncios (pt-BR)

| `RoomEvent.type` | Anúncio (região `role="status"`) | Animação |
|---|---|---|
| `participantJoined` | "{nome} entrou na sala." | entrada na lista |
| `participantLeft` | "{nome} saiu da sala." | — |
| `participantDisconnected` / `participantReconnected` | (só indicador visual na lista) | — |
| `facilitatorChanged` | "{nome} agora é o facilitador." | — |
| `storyStarted` | "Nova história em estimativa: {título}." | — |
| `votesRevealed` | "Votos revelados. Média {média}. Consenso em {valor}." ou "…Sem consenso." | virar as cartas e destacar o consenso |
| `roundReset` | "Nova rodada iniciada. Vote novamente." | — |
| `storyFinalized` / `storySkipped` | "História estimada em {valor}." / "História pulada." | — |
| `sessionEnded` | "Sessão encerrada. Veja o resumo." | — |

Os anúncios que dependem de dados (média, título) são montados a partir do `room:state` já aplicado, nunca de dados do evento.

## Sequência típica

```text
Facilitador (F)            Servidor                       Participante (P)
     │ room:create{nome} ───▶│                                   │
     │◀── ack{roomId,token,view}                                 │
     │                       │◀──── room:peek{roomId} ───────────│
     │                       │───── ack{status:"open"} ─────────▶│
     │                       │◀──── room:join{roomId,nome} ──────│
     │◀── room:state ────────│───── ack{token,view} ────────────▶│
     │◀── room:event(joined) │                                   │
     │ story:add{título} ───▶│                                   │
     │◀── room:state ────────│───── room:state (história atual) ▶│
     │                       │◀──── vote:cast{5} ────────────────│
     │◀── room:state (P.hasVoted=true, sem valor) ──────────────▶│ (me.vote=5)
     │ round:reveal ────────▶│                                   │
     │◀── room:state (votes+result) ────────────────────────────▶│
     │◀── room:event(votesRevealed) ────────────────────────────▶│
```

## Compatibilidade

Não há versionamento de protocolo no MVP: front e servidor são publicados juntos pela mesma instância. Mudanças incompatíveis de payload exigem publicar os dois juntos, o que já é o padrão.
