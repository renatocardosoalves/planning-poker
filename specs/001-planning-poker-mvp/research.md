# Pesquisa (Fase 0): Planning Poker em Tempo Real (MVP)

**Funcionalidade**: [spec.md](./spec.md) | **Plano**: [plan.md](./plan.md) | **Data**: 2026-11-28

Este documento registra as decisões técnicas tomadas para resolver os pontos em aberto do contexto técnico. Cada item segue o formato **Decisão / Justificativa / Alternativas consideradas**. A stack base (monorepo com npm workspaces, Vite + React, Node.js + Socket.IO, Vitest, Playwright) foi definida pelo time; aqui ficam os detalhes que a stack sozinha não resolve.

As APIs de Socket.IO (eventos tipados com generics e callbacks de confirmação) e de `@gsap/react` (`useGSAP`, `contextSafe`, `gsap.matchMedia` revertido junto com o contexto) foram conferidas na documentação atual via Context7.

---

## R1. Separação entre regras de negócio e infraestrutura

**Decisão**: `packages/domain` contém o estado da sala e todas as regras como **funções puras**: `applyCommand(room, actorId, command, now) → { room, events } | DomainError`, `sweep(room, now, { graceMs, idleTtlMs })`, `computeRoundResult(votes)` e `toRoomView(room, viewerId)`. O domínio recebe `now` (epoch em ms) e IDs já gerados como parâmetros. Ele não lê relógio, não gera aleatoriedade e não conhece Socket.IO, React nem `localStorage`.

**Justificativa**: o Princípio II exige regras testáveis sem servidor, navegador ou relógio real. Com funções puras, cada regra (votação, ocultação, média, consenso, sugestão, tolerância, transferência de facilitador, expiração) vira um teste de unidade determinístico escrito antes da implementação (TDD).

**Alternativas consideradas**:
- Classe `Room` com métodos que chamam `Date.now()` e `crypto`: mais curta, mas exige mocks globais nos testes. Rejeitada.
- Máquina de estados com biblioteca (XState): só há dois estados de rodada e dois de sessão. Seria uma dependência sem necessidade concreta (Princípio I). Rejeitada.

## R2. Formato da sincronização: snapshot filtrado por pessoa

**Decisão**: depois de cada comando aceito, o servidor envia a **cada socket da sala** um snapshot completo `room:state` montado por `toRoomView(room, viewerId)`. Cada snapshot tem um `version` monotônico. Antes da revelação, a visão traz apenas `hasVoted` de cada participante, mais o `me.vote` do próprio destinatário. Depois da revelação, traz os votos revelados e o resultado calculado no servidor. O servidor também envia eventos `room:event` (entrada, revelação, consenso, troca de facilitador), usados pelo cliente só para anúncios a leitores de tela e para disparar animações.

**Justificativa**:
- Garante por construção que nenhum valor alheio sai do servidor antes da revelação (FR-013, SC-004, Princípio III). O filtro fica em uma única função pura, coberta por testes.
- Reconexão fica trivial: ao reentrar, a pessoa recebe o snapshot atual (FR-030, cenário 3 da História 5).
- Tamanho: a lista `stories` é enxuta (`{ id, title, status, finalEstimate }`), e a descrição e o link vão só em `currentStory`; outras histórias são buscadas sob demanda com `story:get`. No pior caso (30 participantes, rodada revelada, 50 histórias com título de 200 caracteres e a atual com descrição e link de 2.000 caracteres), o snapshot fica em cerca de 40 KB de JSON (texto ASCII; acentos e emojis ocupam mais bytes em UTF-8). Isso dá cerca de 1,2 MB por mudança para os 30 sockets. O tamanho típico (poucas histórias, descrições curtas) fica abaixo de 10 KB. O pior caso é verificado no `latency.test.ts` ([R15](#r15-limites-e-proteção-contra-abuso)).
- O cliente nunca calcula resultado, consenso nem revelação; ele só exibe o que recebeu (FR-021).

**Alternativas consideradas**:
- Patches incrementais (diffs): menos bytes, mas exigem ordenação, reaplicação e ressincronização, e cada tipo de patch precisaria ser filtrado. Rejeitada (Princípio I).
- Broadcast único para a room, com o `me.vote` enviado à parte: economiza montagens de visão, mas cria dois canais que podem chegar fora de ordem. O ganho de desempenho é irrelevante na escala de 30 pessoas. Rejeitada.

## R3. Rooms do Socket.IO e transporte

**Decisão**: cada sala corresponde a uma room do Socket.IO com o nome `room:<roomId>`. Ela serve para enumerar os sockets da sala na hora de enviar os snapshots (`io.in(room).fetchSockets()` ou um índice local `roomId → Set<socket>`). Usaremos o índice local, que é síncrono e suficiente para uma instância. As configurações:
- transporte padrão, com WebSocket e fallback em long-polling;
- `maxHttpBufferSize` de 16 KB;
- `cors` desligado, porque o servidor serve o front na mesma origem;
- `connectionStateRecovery` **não** é usado;
- heartbeat com `pingInterval: 10_000` e `pingTimeout: 5_000`. Com o padrão (25 s e 20 s), uma queda silenciosa só é percebida em até 45 s; com esses valores, a detecção acontece em ≤ 15 s nos dois lados. Isso mantém o indicador de conexão (R11) e a tolerância de 2 min (R6) próximos do momento real da queda, ao custo de um `ping` a cada 10 s por socket, irrelevante na escala de 30 pessoas por sala.

**Justificativa**: a recuperação de estado é feita pela nossa identidade com token (R5) e pelo snapshot completo (R2). O `connectionStateRecovery` só reenvia pacotes perdidos e não restaura presença nem voto no nosso modelo. Usá-lo duplicaria o mecanismo e criaria um segundo caminho a testar.

**Alternativas consideradas**: WebSocket puro (`ws`) teria uma dependência a menos no cliente. Mas exigiria implementar reconexão com backoff, heartbeat, confirmações e fallback. Socket.IO entrega isso testado e com tipagem de eventos. Rejeitada.

## R4. Identificadores com entropia suficiente

**Decisão**: o ID de sala é `crypto.randomBytes(16).toString("base64url")`, ou seja, 128 bits e 22 caracteres. O token de identidade é `crypto.randomBytes(32).toString("base64url")` (256 bits). Os IDs internos (participante, história) usam `crypto.randomUUID()`. A geração fica atrás de uma interface `IdGenerator` injetada no servidor; o domínio recebe os IDs prontos.

**Justificativa**: o Princípio VI e o requisito do time pedem pelo menos 128 bits. `crypto.randomUUID()` (UUID v4) tem só **122 bits** aleatórios e não atende ao mínimo para o ID de sala. `randomBytes(16)` atende exatamente, sem dependência extra. Nos IDs internos, que não são segredos nem aparecem em links, o UUID é suficiente.

**Alternativas consideradas**:
- `nanoid` com 22 caracteres (cerca de 131 bits): atende, mas adiciona uma dependência para algo que o `node:crypto` já faz. Rejeitada (Princípio I).
- `crypto.randomUUID()` para o ID de sala: entropia insuficiente (122 bits). Rejeitada.

## R5. Identidade e reconexão

**Decisão**:
- Ao criar ou entrar numa sala, o servidor gera um token secreto da pessoa naquela sala. O cliente guarda o token em `localStorage`, na chave `planning-poker:token:<roomId>`, e só ele: nem nome nem voto.
- Em toda (re)conexão, o cliente chama `room:join { roomId, token }`. O servidor procura o participante pelo token:
  - se ele ainda está na lista (dentro da tolerância), restaura nome, papel e voto;
  - se já saiu da lista, mas o token ainda é conhecido pela sala, reinsere a pessoa como participante com o mesmo nome se ele estiver livre; senão, responde `NAME_TAKEN` e o cliente pede outro nome (FR-031). Para isso, a sala guarda um registro `token → último nome` dos ex-participantes enquanto existir;
  - um token desconhecido é tratado como pessoa nova.
- O socket.io-client reconecta sozinho, com backoff. A cada evento `connect`, o cliente repete `room:join` com o token.
- Duas abas do mesmo navegador compartilham o token e, portanto, a mesma identidade. O participante fica conectado enquanto houver pelo menos um socket dele ativo.

**Justificativa**: atende FR-030, FR-031 e SC-006 sem conta e sem coletar dados pessoais (Princípio VI). O token tem 256 bits e só é útil dentro da sala. O registro de ex-participantes fica em memória e é descartado junto com a sala.

**Alternativas consideradas**:
- Cookie de sessão: exigiria uma rota HTTP extra, regras de SameSite e um token por sala dentro do cookie, sem benefício real. Rejeitada.
- `sessionStorage`: não sobrevive a fechar e reabrir a aba (cenário 8 da História 5). Rejeitada.
- Guardar só o hash do token no servidor: o estado fica só em memória e é efêmero, então o ganho é marginal. Fica registrado como melhoria futura caso haja persistência.

## R6. Relógio injetável, tolerância de 2 minutos e expiração de 12 horas

**Decisão**:
- O servidor recebe uma dependência `Clock { now(): number }` e um `Scheduler { every(ms, fn): Cancel }`.
- Um único **varredor** roda a cada 1 s. Para cada sala, ele chama a função pura `sweep(room, now, { graceMs, idleTtlMs })`, com os tempos vindos de `config.ts`, que:
  1. remove quem está desconectado há 2 min ou mais (`disconnectedAt + 120_000 <= now`) e descarta seus votos não revelados (FR-032);
  2. se o removido era o facilitador, transfere o papel ao conectado com menor `joinSeq`; se não houver ninguém conectado, o papel fica vago (`facilitatorId = null`) até a próxima conexão (FR-032a);
  3. informa se a sala está inativa há 12 h ou mais (`lastActivityAt + 43_200_000 <= now`). Nesse caso o servidor a descarta e desconecta os sockets dela (FR-040).
- Nos testes, `ManualClock.advance(ms)` avança o tempo e dispara o varredor de forma síncrona.

**Justificativa**: um único timer global é mais simples e previsível que um timer por participante. A precisão de ±1 s é irrelevante frente a 2 min. Toda a lógica de tempo fica em funções puras, testáveis no domínio; o servidor só agenda. Isso atende ao pedido de relógio injetável e ao Princípio II.

**O que conta como atividade** (`lastActivityAt`): qualquer comando aceito, entrada ou reconexão. Na sessão encerrada, só acessos de visitantes (`room:peek`/`room:join` somente leitura) contam. O resumo continua acessível enquanto houver acesso, e a sala some depois de 12 h sem nenhum.

**Alternativas consideradas**:
- `setTimeout` por participante: muitos timers para cancelar e mais pontos de condição de corrida. Rejeitada.
- Fake timers globais do Vitest no lugar de relógio injetável: funcionam, mas acoplam os testes a detalhes de agendamento. Usaremos o relógio injetável e reservaremos fake timers só onde for inevitável.

## R7. "Participante conectado há mais tempo" (FR-032a)

**Decisão**: cada inserção de participante na lista recebe um `joinSeq` crescente por sala, e o criador recebe 1. O sucessor do facilitador é o participante **conectado** com menor `joinSeq`. Quem sai da lista e depois reentra recebe um `joinSeq` novo, porque entrou de novo. Quem reconecta dentro da tolerância mantém o seu.

**Justificativa**: segue a definição do time ("quem entrou primeiro na sala entre os conectados"). Um contador evita ambiguidade quando duas entradas ocorrem no mesmo milissegundo.

## R8. Cálculo do resultado

**Decisão**: `computeRoundResult(votes)` em `packages/domain`:
- **Média**: média aritmética dos votos numéricos, em `number` sem arredondar; `null` se não houver votos numéricos. A interface formata com `Intl.NumberFormat("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })`, o que dá "4,3".
- **Distribuição**: contagem por carta, na ordem do baralho, só com as cartas que receberam votos, incluindo `?` e `☕`.
- **Consenso**: pelo menos 2 votos numéricos e todos iguais. `?` e `☕` não impedem.
- **Sugestão**: com consenso, o valor do consenso. Sem consenso e com votos numéricos, a carta numérica mais próxima da média, com empate indo para a maior, calculada com **aritmética inteira**: com `n` votos numéricos de soma `soma`, escolhe-se a carta `c` que minimiza `|c × n − soma|`. Sem votos numéricos, `null`.

**Justificativa**: transcreve FR-018 a FR-020 e FR-023 e os exemplos da spec, que viram casos de teste literais: `3,5,5,?` dá média 4,333… e distribuição `{3:1, 5:2, ?:1}`; `8,8,8,☕` dá consenso 8; `5,?,?` dá média 5 sem consenso; só `?` e `☕` dá média nula e nenhuma sugestão. A sugestão não usa a média em ponto flutuante: comparar `|c × n − soma|` só envolve inteiros pequenos, então empates são detectados de forma exata, sem depender de arredondamento (por exemplo, média 4,333… ou 6,5). A média em `number` é usada só para exibição. Os testes cobrem os empates exatos, como 3 e 5, que sugere 5, e 5 e 8, que sugere 8.

## R9. Validação de entradas

**Decisão**: validadores escritos à mão no domínio (`validateDisplayName`, `validateStoryInput`, `isCard`) e checagem de forma dos payloads no servidor, que recusa com `INVALID_PAYLOAD`. Regras:
- **Nome**: aparar espaços nas pontas; de 1 a 30 caracteres, contando pontos de código Unicode; comparação de unicidade com `toLocaleLowerCase("pt-BR")`.
- **Título**: obrigatório, de 1 a 200 caracteres. **Descrição**: até 2.000 caracteres.
- **Link**: `new URL(link)` deve funcionar, o protocolo deve ser `http:` ou `https:` e o tamanho total deve ser de até 2.000 caracteres.
- Todos os textos são tratados como texto puro. O React escapa por padrão, e o projeto não usa `dangerouslySetInnerHTML`; uma regra de lint reforça isso.

**Justificativa**: são poucos eventos e regras simples. Uma biblioteca de schemas (Zod, Valibot) seria a dependência mais pesada do projeto para resolver algumas dezenas de linhas (Princípio I). Colocar os validadores no domínio permite testá-los e reaproveitá-los no cliente para mostrar o erro antes de enviar.

**Alternativas consideradas**: Zod. Ganharia inferência de tipos a partir dos schemas, mas os tipos do protocolo já são escritos à mão em `contracts/`. Rejeitada para o MVP.

## R10. Medição de latência (Princípio III, SC-003 e SC-007)

**Decisão**: duas camadas de medição.
1. **Servidor (Vitest + socket.io-client)**: 30 clientes reais conectados numa sala, contra o servidor rodando em porta efêmera. A amostra cobre as ações do SC-003:
   - **votar**: 100 ações alternando votar e retirar o voto;
   - **entrar**: 20 entradas de um cliente novo, com 29 fixos (cada um é removido com `ManualClock.advance` antes da próxima entrada);
   - **avançar**: 20 `story:skip` com histórias pendentes;
   - **revelar e reiniciar**: 100 ações alternadas no cenário de pior caso ([R15](#r15-limites-e-proteção-contra-abuso)).

   Para cada ação, mede-se o tempo entre o `emit` e a chegada do `room:state` correspondente (pelo `version`) em **todos** os demais clientes. As ações são sequenciais: a próxima só sai depois que a anterior chegou a todos, o que mantém cada socket abaixo do limite de 20 eventos/s. Critério: p95 abaixo de 300 ms para cada ação (SC-003, SC-007). Como todos os clientes estão no mesmo processo, usa-se `performance.now()` como base de tempo única.
2. **E2E (Playwright)**: dois contextos de navegador, A e B, na mesma sala. Em B, um `MutationObserver`, instalado com `page.addInitScript`, registra `performance.timeOrigin + performance.now()` quando o indicador "já votou" de A muda. Em A, registra-se o mesmo carimbo no `pointerdown` da carta. Os contextos rodam na mesma máquina, então os carimbos são comparáveis. São 50 iterações, o teste calcula o p95 e falha se ele passar de 300 ms (SC-003).

**Justificativa**: o E2E mede a experiência real (renderização incluída), e o teste de servidor mede escala. Os dois rodam na CI. Polling no Playwright (`waitForFunction`) somaria o intervalo de polling à medida, por isso o carimbo é feito dentro da página.

**Alternativas consideradas**: medir no servidor com carimbos enviados pelo cliente. Mistura relógios de processos diferentes e não inclui a renderização. Rejeitada.

## R11. Estado da conexão no cliente (FR-033)

**Decisão**: o cliente expõe um dos três estados, derivados **só do estado do socket**, sem usar `navigator.onLine`:
- **conectado**: socket conectado e `room:join` confirmado.
- **reconectando**: a queda foi detectada e as tentativas automáticas estão em andamento, nos primeiros 30 s desde a **detecção**. Com o heartbeat do R3, uma queda silenciosa é detectada em ≤ 15 s.
- **desconectado**: 30 s sem sucesso, contados a partir da detecção (no pior caso, ~45 s depois da queda real). O cliente continua tentando em segundo plano, oferece o botão "Tentar agora" e volta a **conectado** assim que uma tentativa der certo.

Para cumprir o SC-006 (restauração em até 5 s depois que a rede volta), o cliente usa `reconnectionDelayMax: 2000` e chama `socket.connect()` no evento `online` da janela. Esse evento só antecipa a tentativa e não decide o estado exibido.

**Simulação de queda nos E2E**: os testes usam `context.setOffline(true)`. O primeiro passo do `e2e/reconnect.spec.ts` confirma que isso derruba o socket já aberto. Se não derrubar, o fallback é `setOffline(true)` seguido de `window.__socket.io.engine.close()`. O `setOffline` impede a reconexão, e o `close()` provoca a queda na hora. O `window.__socket` é exposto **somente** quando `import.meta.env.MODE === "e2e"`, e nesse caso o `webServer` do Playwright passa a servir um build feito com `vite build --mode e2e`. O build de produção nunca expõe o socket. A alternativa de derrubar a conexão pelo servidor foi descartada: exigiria uma rota ou um evento só de teste no servidor, o que é mais superfície que uma variável global restrita ao modo de teste.

O indicador fica sempre visível no cabeçalho, com ícone e texto. A mudança é anunciada numa região `aria-live="polite"`.

**Justificativa**: o Socket.IO reconecta indefinidamente por padrão, então "desconectado" precisa de um critério observável. Os 30 s distinguem um soluço de rede de uma queda real e cabem dentro da tolerância de 2 min do servidor.

## R12. Animações com GSAP

**Decisão**:
- **Revelação**: o estado revelado é renderizado primeiro, com valores no DOM. Em seguida, um `useGSAP` com `revertOnUpdate` e dependência no `version` da revelação anima `rotationY` das cartas de 180° para 0°, com `stagger` curto e duração total de até 600 ms.
- **Entrada de participante**: fade e deslocamento curto, até 250 ms.
- **Consenso**: um único destaque (escala 1 → 1,05 → 1), até 400 ms.
- Tudo fica dentro de `gsap.matchMedia()` criado dentro do `useGSAP`, com as condições `(prefers-reduced-motion: no-preference)` (movimento completo) e `(prefers-reduced-motion: reduce)` (só opacidade, até 150 ms, ou nenhuma animação).
- Handlers de evento que criam tweens são envolvidos em `contextSafe`.
- O `useGSAP` reverte o contexto, e o `matchMedia` junto, ao desmontar (Princípio V).
- Hover, foco e pressionado usam transições CSS.

**Justificativa**: segue o Princípio V e a documentação atual de `@gsap/react`. Como o estado vem antes da animação, leitores de tela e testes E2E veem os valores imediatamente, sem esperar a animação terminar.

## R13. Roteamento e estado no front

**Decisão**:
- **Sem biblioteca de roteamento**: há só duas rotas, `/` (início e criação) e `/r/:roomId` (sala). Um hook `useRoute()` lê `location.pathname` e usa `history.pushState`.
- **Sem biblioteca de estado**: um store simples por sala (`createRoomStore(socket)`) é consumido com `useSyncExternalStore`. O store guarda o último snapshot (descartando versões antigas), o estado da conexão e a fila de anúncios.

**Justificativa**: Princípio I. React Router ou Redux resolveriam problemas que o app não tem.

## R14. Servir o front e endurecimento do servidor HTTP

**Decisão**:
- `apps/server` cria um `node:http` server. O Socket.IO é anexado a ele, e os arquivos de `apps/web/dist` são servidos com `sirv`, com fallback de SPA para `index.html`.
- Cabeçalhos em todas as respostas: `Content-Security-Policy: default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'`, `Referrer-Policy: no-referrer`, `X-Content-Type-Options: nosniff`.
- Links de história usam `target="_blank" rel="noopener noreferrer"`. Junto com o `Referrer-Policy`, isso impede que o site de destino veja a URL da sala.
- `GET /healthz` responde ao monitoramento de hospedagem.

**Justificativa**: um único processo atende a hospedagem pedida. O `sirv` resolve tipos MIME, cache, ETag e proteção contra *path traversal*, e é pequeno (R-dependências). O `Referrer-Policy: no-referrer` cumpre "não revela a sala ao site de destino" mesmo se um link escapar do `rel`.

**Alternativas consideradas**:
- Express: um framework inteiro só para arquivos estáticos e um healthcheck. Rejeitada.
- Servidor estático escrito à mão: cerca de 60 linhas com risco real de *path traversal* e de erros de MIME e cache. Rejeitada; o `sirv` é mais seguro e menor que o código que substitui.

## R15. Limites e proteção contra abuso

**Decisão** (constantes em `apps/server/src/config.ts`):
- até 30 participantes por sala (FR-007);
- até 500 salas ativas por instância (criação recusada com `SERVER_BUSY`), para manter o pior caso de memória abaixo de 256 MB;
- até 50 histórias por sala;
- criação de salas limitada a 10 por minuto por IP (configurável por `ROOM_CREATE_PER_MINUTE_PER_IP`, que a suíte E2E eleva porque cria dezenas de salas a partir de `127.0.0.1`);
- por socket, um balde de tokens de 20 eventos por segundo, com pico de 40; acima disso o evento é recusado com `RATE_LIMITED`;
- payload máximo de 16 KB.

**Justificativa**: o estado fica em memória numa única instância, então limites explícitos evitam que um abuso derrube a cerimônia de todos. Uma cerimônia típica estima de 5 a 20 histórias, então 50 dá folga sem inflar o pior caso.

**Pior caso do snapshot**: a lista de histórias não traz descrição nem link ([R2](#r2-formato-da-sincronização-snapshot-filtrado-por-pessoa)). Estimativa em JSON ASCII:

| Parte | Tamanho |
|---|---|
| `stories`: 50 × ~300 B (id, título de 200 caracteres, status, estimativa) | ~15 KB |
| `summary`: 50 × ~270 B | ~13 KB |
| `currentStory`: 200 + 2.000 + 2.000 caracteres | ~4,3 KB |
| `participants`: 30 × ~110 B | ~3,3 KB |
| `round` revelada: 30 votos e resultado | ~4 KB |
| **Total por snapshot** | **~40 KB** (antes da mudança: ~240 KB) |

Cada mudança envia um snapshot para cada um dos 30 sockets, cerca de 1,2 MB (antes: ~7 MB). Esse cenário entra no `latency.test.ts` (30 participantes e 50 histórias com descrição de 2.000 caracteres) e precisa manter o p95 abaixo de 300 ms.

**Pior caso de memória**: a mudança no contrato reduz o tráfego, mas **não a memória**, porque o servidor continua guardando a descrição e o link de todas as histórias. Por sala: 50 × 4.200 caracteres = 210 mil caracteres de histórias, mais cerca de 10 mil de participantes, votos e ex-participantes, o que dá cerca de 220 mil caracteres. O V8 guarda strings em 1 byte por caractere quando todos estão no Latin-1 (o português com acentos cabe nisso) e em 2 bytes quando há qualquer caractere fora dele, como um emoji. Isso dá de ~220 KB a ~440 KB por sala, sem contar o *overhead* dos objetos. Com 2.000 salas, o teto teórico ficaria em ~0,45 a 0,9 GB, acima da meta de 256 MB. Por isso o limite foi fixado em **500 salas ativas por instância** (decisão do time em 2026-11-28), com teto teórico de **~110 a ~220 MB**, abaixo de 256 MB com margem. O máximo sem margem seria ~580 salas. O uso real esperado é muito menor (poucas salas cheias, descrições curtas).

## R16. Logs e privacidade

**Decisão**: logs em JSON por linha (`console`), com `ts`, `level`, `event` e `roomRef`. O `roomRef` são os 8 primeiros caracteres hexadecimais do SHA-256 do ID da sala; o ID em si é um segredo, porque quem tem o link entra. Contagens (participantes, votos) são permitidas; **nunca** aparecem nomes, valores de voto, títulos de histórias nem tokens. Um teste do servidor captura a saída de log de uma jornada completa e garante que nenhum nome ou valor de voto aparece nela.

**Justificativa**: Princípio VI ("Logs NÃO DEVEM registrar nomes de participantes nem valores de voto") e LGPD. Uma biblioteca de log (pino) não é necessária para uma instância e algumas linhas de log.

## R17. Execução de TypeScript e build

**Decisão**:
- TypeScript com **project references** (`tsc -b`) para `packages/domain` e `apps/server`. O `tsconfig.base.json` tem `strict: true`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `verbatimModuleSyntax` e `erasableSyntaxOnly`.
- Em desenvolvimento, o servidor roda com `tsx watch`.
- O front é compilado pelo Vite, que consome o código-fonte de `packages/domain` diretamente.
- O Vite dev server faz proxy de `/socket.io` (com `ws: true`) para o servidor.

**Alternativas consideradas**: execução nativa de TypeScript do Node (*type stripping*), que dispensaria `tsx`. Rejeitada no MVP porque o Node não aplica *type stripping* a arquivos resolvidos sob `node_modules`, e os workspaces são ligados por lá; o comportamento com links simbólicos traz risco. Reavaliar quando o setup estiver estável.

## R18. Qualidade e CI

**Decisão**:
- **ESLint** (flat config) com `@eslint/js`, `typescript-eslint` (preset `strictTypeChecked`), `eslint-plugin-react-hooks` e `eslint-plugin-jsx-a11y`, mais `eslint-config-prettier` para evitar conflito com o Prettier. Regras extras: proibir `any` explícito sem comentário de justificativa (`@typescript-eslint/no-explicit-any` com exceção via comentário) e proibir `dangerouslySetInnerHTML` (`react/no-danger`, pela regra equivalente do `jsx-a11y` ou por `no-restricted-syntax`).
- **Versão do ESLint**: fica na v9 enquanto o `eslint-plugin-jsx-a11y` não declarar suporte à v10, cuja instalação falha com conflito de peer dependency. Forçar com `--legacy-peer-deps` foi rejeitado, porque esconderia a incompatibilidade. Reavaliar a cada atualização do plugin.
- **CI no GitHub Actions** (`.github/workflows/ci.yml`), em `ubuntu-latest` com Node 24 LTS: `npm ci` → `npm run format:check` → `npm run lint` → `npm run typecheck` → `npm test` (Vitest de domínio e servidor) → `npm run build` → `npx playwright install --with-deps chromium` → `npm run test:e2e` (Chromium e Mobile Chrome emulado a 360 px). Os relatórios do Playwright são publicados como artefato quando o job falha.

**Justificativa**: Princípios II e VII. O `jsx-a11y` pega erros de acessibilidade estáticos cedo e complementa o axe nos E2E (Princípio IV).

## R19. Acessibilidade das cartas e anúncios

**Decisão**:
- O baralho é um `<fieldset>` com `<legend>`. Cada carta é um `<input type="radio">` nativo, visualmente escondido, com `<label>` estilizado. Os nomes acessíveis são "Carta 5", "Carta ? (não sei)" e "Carta ☕ (pausa)". Isso garante navegação por setas, seleção com espaço e estado anunciado.
- Retirar o voto é um botão separado, "Retirar voto".
- Uma região `role="status"` (polite) anuncia: entrada e saída de participantes, revelação (com média e consenso), troca de facilitador, mudança de conexão e sessão encerrada.
- Depois da revelação, o foco não é movido; o anúncio basta, para não desorientar quem navega.
- Área de toque mínima de 44×44 px, e grade de cartas com 5 colunas abaixo de 480 px.

**Justificativa**: componentes nativos dão comportamento de teclado e de leitor de tela corretos, sem ARIA customizado (Princípio IV, FR-035 e FR-036).

## R20. Tipografia: Montserrat hospedada localmente

**Decisão**: a fonte da interface é a Montserrat, servida pela própria aplicação a partir de `apps/web/public/fonts/`:
- fonte variável, com pesos de 300 a 700 no estilo normal e de 300 a 500 no itálico;
- só os subconjuntos `latin` e `latin-ext`, nos arquivos WOFF2 oficiais do Google Fonts (v31), com a licença SIL OFL 1.1 em `apps/web/public/fonts/OFL.txt`;
- declarada em `apps/web/src/styles/tokens.css` com `font-display: swap` e `unicode-range`, e com `system-ui, sans-serif` como reserva.

**Justificativa**:
- A Montserrat é o padrão tipográfico do time para todos os projetos.
- Servida da mesma origem, ela não exige mudar a CSP (`default-src 'self'`, [R14](#r14-servir-o-front-e-endurecimento-do-servidor-http)) e não envia o IP dos visitantes a terceiros (Princípio VI, LGPD).
- **Custo**: os quatro arquivos somam ~220 KB no repositório, mas o navegador baixa só o que a página usa. O `unicode-range` faz o português, cujos acentos estão no subconjunto `latin`, carregar só esse arquivo: ~37 KB, ou ~76 KB quando há itálico. O `latin-ext` só é baixado se aparecerem caracteres fora do Latin-1, como em alguns nomes de pessoas.
- O `font-display: swap` mostra o texto na hora com a fonte de reserva, então a fonte nunca atrasa a exibição do estado.

**Alternativas consideradas**:
- Google Fonts por CDN (`fonts.googleapis.com`): exigiria abrir a CSP para dois domínios externos, e cada visitante enviaria o próprio IP ao Google. Rejeitada (Princípio VI).
- Pacote `@fontsource/montserrat`: uma dependência npm só para entregar quatro arquivos estáticos, além de atualizações a acompanhar. Rejeitada (Princípio I).
- Só a fonte do sistema: zero bytes, mas contraria o padrão tipográfico do time. Rejeitada.

---

## Itens que ficaram fora (não bloqueiam)

- Persistência e múltiplas instâncias: fora do MVP. Um reinício do servidor apaga as salas, e quem estiver conectado vê "sala expirada" ao reconectar. Esse risco está registrado no plano.
- Telemetria e métricas de produto (por exemplo, SC-010): serão medidas em testes com usuários, não por instrumentação no MVP.
