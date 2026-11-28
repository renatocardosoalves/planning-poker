# Especificação da Funcionalidade: Planning Poker em Tempo Real (MVP)

**Branch da funcionalidade**: `001-planning-poker-mvp`

**Criada em**: 2026-11-28

**Status**: Aprovada

**Entrada**: Descrição do usuário: "App web de Planning Poker para times ágeis estimarem histórias de usuário em tempo real, de forma rápida e sem atrito. Papéis de Facilitador (cria a sala, cadastra histórias, revela votos, reinicia a rodada e passa para a próxima história) e Participante (entra pelo link informando só um nome de exibição). Baralho Fibonacci 0, 1, 2, 3, 5, 8, 13, 21, ? e ☕; votos ocultos até a revelação; revelação com animação de virar cartas, média (ignorando ? e ☕), distribuição e consenso; estimativa final registrada por história; resumo ao final. Tempo real, recuperação após reconexão, indicação do estado da conexão, uso confortável no celular e acessível por teclado e leitor de tela. Fora do escopo: contas, histórico entre sessões, integrações, baralhos personalizados, chat e cronômetro. Motivo: evitar perda de tempo e ancoragem, permitindo voto independente e revelação simultânea."

## Clarifications

### Session 2026-11-28

- Q: O que acontece quando o facilitador encerra a sessão de estimativa, e por quanto tempo o resumo continua acessível antes de a sala ser descartada? → A: Encerrar pede confirmação e deixa a sala somente leitura; o resumo fica visível para os presentes e para quem abrir o link até o descarte por inatividade; não é possível reabrir.
- Q: O que acontece com o papel de facilitador quando ele fica desconectado por mais que a tolerância de 2 minutos ou perde o dispositivo? → A: Após a tolerância, o papel passa automaticamente ao participante conectado há mais tempo, e todos são avisados; se o facilitador original voltar, entra como participante.
- Q: Por quanto tempo o nome de exibição de quem desconectou fica reservado, e o que acontece quando essa pessoa volta pelo mesmo navegador depois de sair da lista? → A: O nome fica reservado só enquanto a pessoa está na lista (conectada ou dentro da tolerância). Ao voltar depois, ela reentra automaticamente com o mesmo nome se ele estiver livre; senão, escolhe outro. Volta como participante e sem o voto não revelado.
- Q: O consenso exige um número mínimo de votos numéricos, e qual estimativa o sistema sugere quando a rodada só tem votos ? e ☕? → A: Consenso exige pelo menos 2 votos numéricos, todos iguais (? e ☕ não impedem). Com apenas ? e ☕, não há sugestão: o facilitador escolhe uma carta, reinicia a rodada ou pula a história.
- Q: O link opcional da história deve aceitar apenas endereços http/https? → A: Sim. Só são aceitos endereços completos começando por http:// ou https://, com até 2.000 caracteres; outros são recusados com mensagem clara. O link abre em nova aba sem revelar a sala ao site de destino.

## Cenários de Usuário e Testes *(obrigatório)*

### História de Usuário 1 - Criar sala, entrar e votar às cegas (Prioridade: P1)

O facilitador cria uma sala e recebe um link para compartilhar. Os participantes abrem o link, informam apenas um nome de exibição e entram. Todos veem a lista de presentes. O facilitador informa a história a ser estimada (título e, opcionalmente, descrição ou link). Cada pessoa escolhe uma carta do baralho Fibonacci e pode trocá-la até a revelação. Enquanto os votos não são revelados, todos veem apenas quem já votou, nunca o valor.

**Por que esta prioridade**: é o núcleo do produto. Sem sala, entrada sem atrito e voto independente e oculto, não há Planning Poker nem proteção contra ancoragem.

**Teste independente**: criar uma sala, abrir o link em dois ou mais dispositivos, entrar com nomes diferentes, cadastrar uma história e votar. Verificar que cada pessoa vê os presentes e o indicador "já votou" dos demais, sem enxergar nenhum valor.

**Cenários de aceitação**:

1. **Dado** que um visitante está na página inicial, **Quando** ele cria uma sala, **Então** ele se torna o facilitador dessa sala e recebe um link de compartilhamento que pode copiar com uma única ação.
2. **Dado** um link de sala válido, **Quando** um participante o abre, informa um nome de exibição e confirma, **Então** ele entra na sala sem cadastro, login ou e-mail, e todos os presentes passam a vê-lo na lista em tempo real.
3. **Dado** que o facilitador está na sala, **Quando** ele informa o título de uma história (com descrição ou link opcionais) e a define como atual, **Então** todos os presentes veem essa história como a que está em estimativa.
4. **Dado** uma história em votação, **Quando** um participante escolhe uma carta, **Então** sua carta fica marcada como selecionada para ele e os demais veem apenas que ele já votou.
5. **Dado** que um participante já votou e os votos não foram revelados, **Quando** ele escolhe outra carta ou desmarca a atual, **Então** seu voto é substituído ou removido e o indicador "já votou" dos demais reflete isso.
6. **Dado** votos registrados e ainda não revelados, **Quando** qualquer pessoa observa a sala, **Então** nenhum valor de voto alheio é exibido nem está disponível no dispositivo dela.

---

### História de Usuário 2 - Revelar votos e ver o resultado (Prioridade: P1)

O facilitador revela os votos. Todos veem, ao mesmo tempo, as cartas virando com animação, a média dos votos numéricos (ignorando ? e ☕), a distribuição dos votos e a indicação de consenso quando todos os votos numéricos são iguais.

**Por que esta prioridade**: a revelação simultânea é o momento que gera a discussão e a estimativa. Junto da História 1, forma o MVP mínimo utilizável.

**Teste independente**: com uma sala com votos registrados, o facilitador revela e todos os dispositivos mostram os mesmos valores, a mesma média, a mesma distribuição e o mesmo indicador de consenso.

**Cenários de aceitação**:

1. **Dado** pelo menos um voto registrado, **Quando** o facilitador revela os votos, **Então** todos os presentes veem o voto de cada participante, com a animação de virar as cartas.
2. **Dado** votos 3, 5, 5 e ?, **Quando** os votos são revelados, **Então** a média exibida é 4,3 (o ? é ignorado) e a distribuição mostra 3 → 1 voto, 5 → 2 votos e ? → 1 voto.
3. **Dado** votos 8, 8, 8 e ☕, **Quando** os votos são revelados, **Então** a sala indica consenso em 8.
4. **Dado** votos 5 e 8, **Quando** os votos são revelados, **Então** a sala indica que não houve consenso.
5. **Dado** apenas votos ? e ☕, **Quando** os votos são revelados, **Então** a média é exibida como indisponível ("—") e não há indicação de consenso.
6. **Dado** votos 5, ? e ?, **Quando** os votos são revelados, **Então** a média é 5,0 e a sala indica que não houve consenso, porque há apenas um voto numérico.
7. **Dado** que os votos foram revelados, **Quando** um participante tenta escolher ou trocar uma carta, **Então** a ação não é permitida até que uma nova rodada seja iniciada.
8. **Dado** que nenhum voto foi registrado, **Quando** o facilitador observa a sala, **Então** a ação de revelar fica indisponível.

---

### História de Usuário 3 - Reiniciar rodada, registrar estimativa e avançar (Prioridade: P2)

Depois da revelação, o facilitador pode reiniciar a rodada da mesma história (os votos são apagados e todos votam de novo) ou registrar a estimativa final e passar para a próxima história. A estimativa final de cada história fica registrada na sala.

**Por que esta prioridade**: permite estimar várias histórias em sequência na mesma sessão, que é o uso real numa cerimônia. Sem ela, o produto serve para uma única história por vez.

**Teste independente**: revelar votos, reiniciar a rodada e confirmar que os votos foram limpos para todos; depois revelar de novo, registrar uma estimativa final, passar para a próxima história e confirmar que a anterior aparece com sua estimativa registrada.

**Cenários de aceitação**:

1. **Dado** uma história com votos revelados, **Quando** o facilitador reinicia a rodada, **Então** todos os votos são apagados, as cartas voltam a ficar ocultas e todos podem votar novamente na mesma história.
2. **Dado** uma história com votos revelados e consenso em 5, **Quando** o facilitador vai registrar a estimativa final, **Então** o valor 5 vem sugerido e ele pode confirmá-lo ou escolher outra carta numérica do baralho.
3. **Dado** uma história com votos revelados sem consenso e com ao menos um voto numérico, **Quando** o facilitador registra a estimativa final, **Então** ele escolhe qualquer carta numérica do baralho, e o valor sugerido é a carta numérica do baralho mais próxima da média (em empate, a maior).
4. **Dado** uma história com votos revelados apenas ? e ☕, **Quando** o facilitador vai registrar a estimativa final, **Então** nenhum valor vem sugerido, e ele pode escolher uma carta numérica, reiniciar a rodada ou pular a história.
5. **Dado** uma estimativa final registrada, **Quando** o facilitador passa para a próxima história, **Então** a nova história se torna a atual para todos, com votação zerada e cartas ocultas.
6. **Dado** que o facilitador cadastrou várias histórias antecipadamente, **Quando** ele passa para a próxima, **Então** a próxima história pendente da lista é apresentada automaticamente.
7. **Dado** uma história atual, **Quando** o facilitador decide pulá-la, **Então** ela é registrada como "sem estimativa" e a próxima história é apresentada.

---

### História de Usuário 4 - Resumo das histórias estimadas (Prioridade: P2)

Ao final, todos veem um resumo das histórias estimadas na sala, com a estimativa final de cada uma.

**Por que esta prioridade**: fecha a sessão e dá ao time o resultado a levar para o backlog. Agrega valor, mas o produto já é útil sem ele.

**Teste independente**: estimar duas ou mais histórias, encerrar a sessão e verificar que todos veem a lista com título, estimativa final e soma dos pontos.

**Cenários de aceitação**:

1. **Dado** histórias com estimativa registrada, **Quando** o facilitador encerra a sessão de estimativa e confirma, **Então** a sala passa a ser somente leitura e todos os presentes veem o resumo com título, estimativa final (ou "sem estimativa") de cada história e a soma das estimativas numéricas.
2. **Dado** uma sessão em andamento, **Quando** qualquer pessoa consulta o resumo parcial, **Então** ela vê as histórias já estimadas até o momento.
3. **Dado** o resumo exibido, **Quando** uma pessoa usa a ação de copiar o resumo, **Então** o conteúdo é copiado como texto simples para colar em outra ferramenta.
4. **Dado** uma sessão encerrada e ainda não descartada, **Quando** qualquer pessoa abre o link da sala, **Então** ela vê o resumo em modo somente leitura, sem precisar informar nome e sem poder votar, cadastrar histórias ou reabrir a sessão.

---

### História de Usuário 5 - Conexão resiliente e estado visível (Prioridade: P2)

Se alguém perde a conexão e volta, recupera sua presença e seu voto da rodada atual sem precisar entrar ou votar de novo. Todos têm uma indicação visual clara do estado da própria conexão, e veem quando outra pessoa está desconectada.

**Por que esta prioridade**: reuniões acontecem em redes instáveis e no celular. Sem recuperação, uma queda obriga a reentrar e votar de novo, gerando atrito e erros.

**Teste independente**: votar, derrubar a conexão de um dispositivo, restabelecê-la e verificar que a pessoa continua na lista, com o mesmo nome, papel e voto, e que o indicador de conexão passou por "reconectando" e voltou a "conectado".

**Cenários de aceitação**:

1. **Dado** um participante que votou, **Quando** sua conexão cai e volta durante a mesma rodada, **Então** ele reaparece com o mesmo nome e o mesmo voto, sem nova ação.
2. **Dado** um participante cuja conexão caiu, **Quando** os demais observam a lista de presentes, **Então** ele aparece como desconectado, e não como ausente, durante o período de tolerância.
3. **Dado** um participante desconectado, **Quando** a rodada é revelada ou reiniciada enquanto ele está fora, **Então** ao voltar ele vê o estado atual da sala (votos revelados ou nova rodada).
4. **Dado** qualquer pessoa na sala, **Quando** o estado da sua conexão muda, **Então** um indicador visual e textual mostra "conectado", "reconectando" ou "desconectado", e a mudança é anunciada a leitores de tela.
5. **Dado** que o facilitador perde a conexão, **Quando** ele volta no mesmo dispositivo e navegador dentro da tolerância de 2 minutos, **Então** ele recupera o papel de facilitador.
6. **Dado** que o facilitador está desconectado há mais de 2 minutos e há outros participantes conectados, **Quando** a tolerância expira, **Então** o papel de facilitador passa ao participante conectado há mais tempo na sala, todos veem quem é o novo facilitador e a mudança é anunciada a leitores de tela.
7. **Dado** que o papel de facilitador foi transferido, **Quando** o facilitador original volta, **Então** ele entra como participante comum, sem recuperar o papel.
8. **Dado** uma pessoa que fecha e reabre o link no mesmo dispositivo e navegador dentro da tolerância de 2 minutos, **Quando** a sala ainda existe, **Então** ela volta com sua identidade, nome, papel e voto anteriores, sem precisar informar o nome de novo.
9. **Dado** uma pessoa que saiu da lista por exceder a tolerância, **Quando** ela reabre o link no mesmo dispositivo e navegador e seu nome anterior está livre, **Então** ela reentra automaticamente com esse nome, como participante e sem o voto não revelado anterior.
10. **Dado** uma pessoa que saiu da lista por exceder a tolerância, **Quando** ela reabre o link e outra pessoa presente já usa seu nome anterior, **Então** ela é convidada a escolher outro nome antes de entrar.

---

### História de Usuário 6 - Uso no celular, por teclado e por leitor de tela (Prioridade: P3)

Qualquer pessoa consegue usar todas as funcionalidades confortavelmente no celular, apenas pelo teclado ou com um leitor de tela.

**Por que esta prioridade**: é um requisito transversal que vale para todas as histórias acima; está listado separadamente para ser verificado de forma explícita.

**Teste independente**: percorrer a jornada completa (criar, entrar, votar, revelar, reiniciar, avançar, ver resumo) em uma tela de 360 px de largura, apenas com teclado e com um leitor de tela ativo.

**Cenários de aceitação**:

1. **Dado** uma tela de 360 px de largura, **Quando** a pessoa usa qualquer tela do app, **Então** não há rolagem horizontal e as cartas têm área de toque confortável.
2. **Dado** uma pessoa usando apenas o teclado, **Quando** ela percorre a sala, **Então** consegue escolher e trocar cartas e, se facilitadora, executar todas as ações, com foco sempre visível e em ordem lógica.
3. **Dado** um leitor de tela ativo, **Quando** alguém entra na sala, os votos são revelados ou há consenso, **Então** essas mudanças são anunciadas.
4. **Dado** que a pessoa ativou a preferência de reduzir movimento, **Quando** os votos são revelados, **Então** a animação de virar as cartas é substituída por uma transição mínima, sem perda de informação.

---

### Casos de Borda

- **Link inválido ou sala expirada**: quem abrir o link vê uma mensagem clara de que a sala não existe ou expirou, com a opção de criar uma nova sala.
- **Nome duplicado**: se o nome informado já está em uso por outra pessoa da lista de presentes, conectada ou desconectada dentro da tolerância (sem diferenciar maiúsculas e minúsculas), a pessoa é convidada a escolher outro nome. Quando alguém sai da lista, seu nome fica livre para outra pessoa.
- **Nome vazio ou longo demais**: nomes vazios ou só com espaços são rejeitados; nomes acima de 30 caracteres não são aceitos.
- **Entrada no meio da rodada**: quem entra durante a votação pode votar na rodada atual; quem entra após a revelação vê o resultado e vota na próxima rodada.
- **Participante sai durante a votação**: se a pessoa não voltar dentro do período de tolerância, ela sai da lista e seu voto não revelado é descartado; votos já revelados permanecem no resultado daquela rodada.
- **Facilitador ausente**: durante a tolerância de 2 minutos, a sala continua aceitando votos, mas as ações de facilitador ficam indisponíveis. Ao fim da tolerância, o papel é transferido ao participante conectado há mais tempo. Se não houver ninguém conectado, o papel fica com a primeira pessoa que se conectar à sala, inclusive o facilitador original.
- **Facilitador perde o dispositivo**: o caso é tratado como desconexão: depois da tolerância, o papel é transferido automaticamente.
- **Revelação sem votos**: não é possível revelar enquanto ninguém votou.
- **Ações simultâneas**: se um participante troca o voto no mesmo instante em que o facilitador revela, vale o estado registrado no momento da revelação, e todos veem o mesmo resultado.
- **Sem histórias pendentes**: ao passar para a próxima sem histórias pendentes, o facilitador é convidado a cadastrar uma nova história ou a encerrar a sessão.
- **Média com casas decimais**: a média é exibida com uma casa decimal, com vírgula como separador (ex.: 4,3).
- **Link da história**: só são aceitos endereços completos começando por http:// ou https://, com até 2.000 caracteres; qualquer outro (por exemplo, javascript: ou data:) é recusado com mensagem clara. O link aceito é exibido como clicável, abre em nova aba e não revela a sala ao site de destino. Textos informados (título, descrição) nunca são interpretados como conteúdo executável nem viram links clicáveis.
- **Sessão encerrada**: depois do encerramento, nenhuma ação de votação ou de facilitador fica disponível; quem abrir o link vê apenas o resumo, até a sala ser descartada por inatividade.
- **Sala inativa**: após o período de inatividade, a sala e seus dados são descartados; quem tentar acessá-la depois vê a mensagem de sala expirada.
- **Sala cheia**: ao atingir o limite de participantes, novos visitantes recebem uma mensagem de que a sala está cheia.

## Requisitos *(obrigatório)*

### Requisitos Funcionais

**Sala e acesso**

- **FR-001**: O sistema DEVE permitir que qualquer visitante crie uma sala sem cadastro, tornando-se o facilitador dessa sala.
- **FR-002**: O sistema DEVE gerar para cada sala um link de compartilhamento único, imprevisível e não enumerável, e oferecer uma ação para copiá-lo.
- **FR-003**: O sistema DEVE permitir que qualquer pessoa com o link entre na sala informando apenas um nome de exibição (1 a 30 caracteres, sem contar espaços nas pontas), sem cadastro, login ou e-mail.
- **FR-004**: O sistema DEVE impedir dois participantes com o mesmo nome de exibição na lista de presentes da mesma sala, sem diferenciar maiúsculas e minúsculas. O nome de quem está desconectado dentro da tolerância continua reservado; quando a pessoa sai da lista, o nome fica livre.
- **FR-005**: O sistema DEVE exibir a todos a lista de presentes, indicando quem é o facilitador, quem está desconectado e, na rodada atual, quem já votou.
- **FR-006**: O facilitador DEVE também poder votar, como qualquer participante.
- **FR-007**: O sistema DEVE suportar ao menos 30 participantes simultâneos por sala e recusar novas entradas além do limite com mensagem clara.

**Histórias**

- **FR-008**: O facilitador DEVE poder cadastrar histórias com título obrigatório (até 200 caracteres) e, opcionalmente, descrição (até 2.000 caracteres) e um link, que DEVE ser um endereço completo http:// ou https:// com até 2.000 caracteres; links com outros esquemas DEVEM ser recusados com mensagem clara.
- **FR-009**: O facilitador DEVE poder cadastrar várias histórias antecipadamente, formando uma lista ordenada de histórias pendentes. Ele DEVE poder editar histórias pendentes ou a atual, e remover apenas pendentes; a atual pode ser pulada (FR-024).
- **FR-010**: O sistema DEVE manter exatamente uma história atual por vez, visível a todos os presentes.

**Votação**

- **FR-011**: O sistema DEVE oferecer o baralho fixo: 0, 1, 2, 3, 5, 8, 13, 21, ? e ☕.
- **FR-012**: Cada participante DEVE poder escolher uma carta, trocá-la ou retirar o voto enquanto os votos da rodada não forem revelados.
- **FR-013**: Antes da revelação, o sistema DEVE informar aos presentes apenas quem já votou; o valor de nenhum voto alheio DEVE ser enviado ou ficar disponível a qualquer dispositivo antes da revelação.
- **FR-014**: Somente o facilitador DEVE poder revelar votos, reiniciar a rodada, registrar a estimativa final, pular uma história, passar para a próxima e encerrar a sessão.
- **FR-015**: A ação de revelar DEVE ficar indisponível enquanto não houver pelo menos um voto na rodada.
- **FR-016**: Após a revelação, o sistema DEVE impedir a escolha ou troca de cartas até que uma nova rodada seja iniciada.

**Revelação e resultado**

- **FR-017**: Ao revelar, o sistema DEVE mostrar a todos, ao mesmo tempo, o voto de cada participante, com uma animação de virar as cartas.
- **FR-018**: O sistema DEVE calcular e exibir a média aritmética apenas dos votos numéricos, ignorando ? e ☕, com uma casa decimal; sem votos numéricos, a média DEVE ser exibida como indisponível.
- **FR-019**: O sistema DEVE exibir a distribuição dos votos: quantas vezes cada carta foi escolhida, incluindo ? e ☕.
- **FR-020**: O sistema DEVE indicar consenso quando houver pelo menos 2 votos numéricos e todos os votos numéricos forem iguais (? e ☕ não impedem consenso), destacando o valor do consenso. Com menos de 2 votos numéricos, não há consenso.
- **FR-021**: O resultado exibido (votos, média, distribuição e consenso) DEVE ser idêntico para todos os presentes e determinado de forma central, nunca por cada dispositivo isoladamente.

**Rodadas e estimativa final**

- **FR-022**: O facilitador DEVE poder reiniciar a rodada da história atual, apagando todos os votos e voltando ao estado de votação oculta para todos.
- **FR-023**: O facilitador DEVE poder registrar a estimativa final da história atual escolhendo uma carta numérica do baralho; o sistema DEVE sugerir o valor do consenso, quando houver, ou a carta numérica mais próxima da média (em empate, a maior). Sem votos numéricos, o sistema NÃO DEVE sugerir valor.
- **FR-024**: O facilitador DEVE poder pular a história atual, que fica registrada como "sem estimativa".
- **FR-025**: Ao passar para a próxima história, o sistema DEVE apresentar a próxima história pendente (ou pedir o cadastro de uma nova) com a votação zerada.
- **FR-026**: O sistema DEVE manter registradas na sala, enquanto ela existir, as histórias estimadas com sua estimativa final.

**Resumo**

- **FR-027**: O sistema DEVE oferecer a todos os presentes um resumo com cada história tratada, sua estimativa final (ou "sem estimativa") e a soma das estimativas numéricas, disponível a qualquer momento e exibido a todos quando o facilitador encerrar a sessão.
- **FR-028**: O sistema DEVE permitir copiar o resumo como texto simples.
- **FR-028a**: Encerrar a sessão DEVE exigir confirmação do facilitador e é irreversível: a sala passa a ser somente leitura, sem votação, cadastro de histórias, ações de facilitador ou entrada de novos participantes, e qualquer pessoa que abrir o link vê apenas o resumo até a sala ser descartada.

**Tempo real e conexão**

- **FR-029**: Toda mudança no estado da sala (entradas, saídas, votos registrados, revelação, nova rodada, nova história, encerramento) DEVE aparecer para todos os presentes em tempo real, sem recarregar a página.
- **FR-030**: O sistema DEVE reconectar automaticamente após uma queda e restaurar a presença, o nome, o papel e o voto da rodada atual da pessoa, sem ação dela.
- **FR-031**: O sistema DEVE reconhecer a mesma pessoa ao reabrir o link no mesmo dispositivo e navegador enquanto a sala existir. Dentro da tolerância, DEVE restaurar nome, papel e voto. Depois da tolerância, DEVE reinseri-la automaticamente como participante com o nome anterior se ele estiver livre, ou pedir outro nome se estiver em uso, sem restaurar papel de facilitador já transferido nem voto não revelado.
- **FR-032**: O sistema DEVE manter um participante desconectado na lista, marcado como desconectado, por um período de tolerância de 2 minutos; depois disso, ele sai da lista e seu voto não revelado é descartado.
- **FR-032a**: Quando o facilitador ficar desconectado além da tolerância, o sistema DEVE transferir automaticamente o papel de facilitador ao participante conectado há mais tempo na sala e informar a todos quem é o novo facilitador. Se ninguém estiver conectado, o papel DEVE ficar com a primeira pessoa que se conectar. A sala DEVE ter sempre no máximo um facilitador.
- **FR-033**: O sistema DEVE exibir de forma permanente um indicador visual e textual do estado da conexão: "conectado", "reconectando" ou "desconectado".

**Experiência, acessibilidade e privacidade**

- **FR-034**: Todas as telas DEVEM funcionar sem rolagem horizontal a partir de 360 px de largura e ser confortáveis para uso por toque.
- **FR-035**: Todas as funcionalidades DEVEM ser operáveis apenas pelo teclado, com foco visível e ordem de foco lógica.
- **FR-036**: As mudanças de estado relevantes (entrada de participante, revelação, consenso, mudança de conexão) DEVEM ser anunciadas a leitores de tela, e cada carta DEVE ter nome acessível e estado de seleção perceptível.
- **FR-037**: A interface DEVE atender aos requisitos de contraste da WCAG 2.2 nível AA.
- **FR-038**: Com a preferência de reduzir movimento ativa, as animações DEVEM ser removidas ou substituídas por transições mínimas, sem perda de informação; animações nunca devem atrasar a exibição do estado.
- **FR-039**: O sistema NÃO DEVE coletar dados pessoais além do nome de exibição e dos votos da sala, e NÃO DEVE registrar nomes nem valores de voto em logs.
- **FR-040**: Os dados de uma sala DEVEM ser descartados após um período de inatividade (definido no plano), esteja a sessão em andamento ou encerrada. Encerrar a sessão não descarta a sala imediatamente.
- **FR-041**: Todos os textos da interface DEVEM estar em português do Brasil.

### Entidades-Chave

- **Sala**: espaço de uma sessão de estimativa. Tem um identificador imprevisível usado no link, um facilitador, a lista de participantes, a lista ordenada de histórias, a história atual e o estado da sessão (em andamento ou encerrada — somente leitura). É efêmera e é descartada por inatividade.
- **Participante**: pessoa presente na sala. Tem nome de exibição, papel (facilitador ou participante), estado de conexão (conectado ou desconectado) e uma identidade que permite reconhecê-lo ao reconectar.
- **História**: item a estimar. Tem título, descrição e link opcionais (somente http/https), posição na lista, estado (pendente, em estimativa, estimada ou sem estimativa) e estimativa final.
- **Rodada**: uma tentativa de votação de uma história. Tem estado (votação aberta ou revelada) e o conjunto de votos; reiniciar cria uma nova rodada da mesma história.
- **Voto**: carta escolhida por um participante em uma rodada. Um participante tem no máximo um voto por rodada; o valor permanece oculto até a revelação.
- **Resultado da rodada**: calculado na revelação: média dos votos numéricos (ou indisponível), distribuição por carta, indicação de consenso (mínimo de 2 votos numéricos iguais) com o valor correspondente e estimativa sugerida (ausente quando não há votos numéricos).

## Critérios de Sucesso *(obrigatório)*

### Resultados Mensuráveis

- **SC-001**: Um facilitador cria uma sala e copia o link em menos de 30 segundos a partir da página inicial.
- **SC-002**: Um participante que recebe o link entra na sala em menos de 15 segundos, informando apenas o nome.
- **SC-003**: Em condições normais de rede, uma ação de qualquer pessoa (entrar, votar, revelar, reiniciar, avançar) aparece para os demais presentes em menos de 300 ms em 95% dos casos.
- **SC-004**: Em 100% das verificações, nenhum valor de voto alheio fica disponível em qualquer dispositivo antes da revelação.
- **SC-005**: Em 100% dos casos testados, a média, a distribuição e o consenso exibidos estão corretos e são idênticos em todos os dispositivos da sala.
- **SC-006**: Após uma queda de conexão de até 2 minutos, a pessoa recupera presença, papel e voto automaticamente, em até 5 segundos após a rede voltar, em 95% dos casos.
- **SC-007**: Uma sala com 30 participantes conectados mantém o tempo de atualização de SC-003.
- **SC-008**: A jornada completa (criar, entrar, votar, revelar, reiniciar, avançar, resumo) pode ser concluída em tela de 360 px, apenas com teclado e com leitor de tela, sem nenhuma violação de WCAG 2.2 AA nas verificações automatizadas.
- **SC-009**: Um time de 5 a 8 pessoas estima 10 histórias em uma única sessão sem precisar sair, recarregar ou recriar a sala.
- **SC-010**: Em testes com usuários, ao menos 90% dos participantes de primeira viagem votam na primeira rodada sem ajuda.

## Premissas

- O facilitador é identificado pelo dispositivo e navegador que criou a sala. Se ele ficar desconectado além da tolerância, inclusive por limpar os dados do navegador ou trocar de dispositivo, o papel é transferido automaticamente (FR-032a). Não há transferência manual do papel no MVP.
- A identidade de cada pessoa na sala é mantida apenas no próprio dispositivo e navegador, sem conta; abrir o link em outro navegador cria uma nova pessoa.
- O facilitador também vota, por padrão, como os demais participantes.
- A estimativa final é sempre uma carta numérica do baralho, escolhida pelo facilitador, com sugestão automática (consenso ou carta mais próxima da média; sem sugestão quando só há votos ? e ☕).
- O período de tolerância para desconexão é de 2 minutos; o período de inatividade para descartar a sala é de 12 horas sem atividade, conforme definido no plano.
- O limite de 30 participantes por sala atende times ágeis típicos; salas maiores não são objetivo do MVP.
- A sessão é encerrada explicitamente pelo facilitador, de forma irreversível; o resumo continua visível em modo somente leitura a qualquer pessoa com o link enquanto a sala existir.
- O app é usado em navegadores modernos de computador e celular com conexão à internet; não há modo offline.
- Ficam fora do escopo do MVP: contas de usuário, histórico entre sessões, integração com Jira ou outras ferramentas, baralhos personalizados, chat, cronômetro, exportação em arquivo e transferência manual do papel de facilitador.
