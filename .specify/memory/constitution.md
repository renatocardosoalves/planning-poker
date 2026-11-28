<!--
Relatório de Impacto da Sincronização (Sync Impact Report)
- Mudança de versão: 1.0.0 → 1.1.0 (MINOR: ampliação relevante de orientações existentes;
  nenhum princípio removido ou renomeado)
- Princípios modificados (títulos inalterados):
  - III. Tempo Real Confiável: nova regra exigindo que o plano defina como a meta de latência
    de 300 ms será medida e verificada.
  - V. Animações com Propósito (GSAP): a obrigatoriedade do GSAP passa a valer para animações
    de feedback; transições simples de estado (hover, foco, pressionado) PODEM usar CSS.
- Restrições Técnicas: referência ao Princípio V ajustada para "GSAP para animações de
  feedback", alinhada à emenda acima (só redação).
- Seções adicionadas: nenhuma
- Seções removidas: nenhuma
- Templates dependentes (.specify/templates/*): não modificados por este comando; eles leem a
  constituição em tempo de execução. O Constitution Check de /speckit.plan deve verificar a
  nova regra de medição de latência (III).
- TODOs pendentes: nenhum
-->

# Constituição do Planning Poker

Planning Poker é um aplicativo web para que times ágeis estimem histórias de usuário em tempo
real. Esta constituição define os princípios inegociáveis que orientam especificação, plano,
implementação e revisão do produto.

## Princípios Fundamentais

### I. Simplicidade e MVP Primeiro

- Cada entrega DEVE conter o menor conjunto de funcionalidades capaz de gerar valor para o time
  que estima.
- NÃO DEVE ser introduzida abstração, camada, padrão arquitetural ou dependência sem uma
  necessidade concreta e presente (YAGNI); necessidades hipotéticas futuras não contam.
- Toda dependência nova DEVE ter sua necessidade registrada no plano (`plan.md`), incluindo a
  alternativa mais simples considerada e o motivo de ter sido rejeitada.
- Qualquer complexidade além do mínimo DEVE ser justificada na tabela "Complexity Tracking" do
  plano; sem justificativa, o plano NÃO DEVE ser aprovado.

**Justificativa**: um MVP enxuto chega mais rápido às mãos dos times, gera feedback real e
mantém o código fácil de mudar. Complexidade prematura custa caro e raramente se paga.

### II. Testes nas Regras de Negócio (INEGOCIÁVEL)

- As regras de votação, ocultação e revelação de votos, cálculo de média e detecção de consenso
  DEVEM ter testes automatizados escritos antes da implementação (TDD: teste escrito → teste
  falha → implementação → teste passa → refatoração).
- Código dessas regras NÃO DEVE ser integrado sem que os testes correspondentes existam e passem.
- Os fluxos críticos — criar sala, entrar na sala, votar, revelar votos e iniciar nova rodada —
  DEVEM ter testes de integração ou ponta a ponta (E2E).
- A suíte de testes DEVE rodar automaticamente e passar antes de qualquer merge.
- As regras de negócio DEVEM ser isoladas de rede e interface, de forma que possam ser testadas
  sem servidor, navegador ou relógio real.

**Justificativa**: a confiança do time no resultado de uma estimativa depende de regras
corretas. Um erro de média, um voto revelado antes da hora ou um consenso falso destrói o valor
do produto; por isso essas regras não admitem exceção.

### III. Tempo Real Confiável

- O estado da sala DEVE ser sincronizado entre todos os participantes, com meta de latência
  inferior a 300 ms entre a ação de um participante e sua exibição para os demais, em condições
  normais de rede.
- O plano DEVE definir como essa latência será medida e verificada (por exemplo, um teste
  automatizado que mede o tempo entre a ação de um participante e sua exibição para outro
  cliente).
- O servidor DEVE ser a única fonte da verdade do estado da sala; o cliente NÃO DEVE decidir
  sozinho resultado de rodada, revelação ou consenso.
- O valor dos votos NÃO DEVE ser enviado a nenhum cliente antes da revelação; antes dela, os
  clientes recebem apenas a informação de quem já votou.
- O sistema DEVE tolerar quedas e reconexões: ao reconectar, o participante DEVE recuperar sua
  presença e seu voto da rodada atual sem precisar votar novamente.
- O cliente DEVE indicar visualmente o estado da conexão (conectado, reconectando, desconectado).

**Justificativa**: Planning Poker só funciona se todos enxergam o mesmo estado ao mesmo tempo.
Manter os votos no servidor até a revelação evita ancoragem e trapaça, e a tolerância a
reconexão evita que uma rede instável atrapalhe a cerimônia.

### IV. Acessibilidade e Mobile First

- A interface DEVE estar em conformidade com a WCAG 2.2 nível AA.
- Todas as funcionalidades DEVEM ser operáveis apenas por teclado, com foco visível e ordem de
  foco lógica.
- O contraste de texto e de elementos interativos DEVE atender aos mínimos da WCAG 2.2 AA
  (4.5:1 para texto normal, 3:1 para texto grande e componentes de interface).
- Mudanças de estado relevantes (participante entrou, votos revelados, consenso) DEVEM ser
  anunciadas a leitores de tela.
- O layout DEVE ser projetado primeiro para telas pequenas e DEVE funcionar sem rolagem
  horizontal a partir de 360 px de largura.
- Verificações automatizadas de acessibilidade DEVEM fazer parte dos testes dos fluxos críticos.

**Justificativa**: times são diversos e muitos participantes votam pelo celular durante a
reunião. Um produto que exclui parte do time não cumpre sua função.

### V. Animações com Propósito (GSAP)

- Animações de feedback (revelação de votos, entrada de participantes, destaque de consenso)
  DEVEM ser implementadas com GSAP. Transições simples de estado de interface (hover, foco,
  pressionado) PODEM usar CSS.
- Toda animação DEVE ter propósito de feedback, como virar as cartas na revelação, sinalizar a
  entrada de participantes ou destacar o consenso; animações puramente decorativas NÃO DEVEM ser
  adicionadas.
- Com `prefers-reduced-motion: reduce` ativo, as animações DEVEM ser removidas ou substituídas
  por transições mínimas, sem perda de informação.
- Animações NUNCA DEVEM bloquear a interação do usuário nem atrasar a aplicação de uma
  atualização de estado; o estado é aplicado primeiro e a animação o acompanha.
- Animações DEVEM ser limpas ao desmontar componentes, sem deixar timelines ou listeners ativos.

**Justificativa**: o movimento torna a revelação e o consenso claros e prazerosos, mas não pode
custar acessibilidade, desempenho nem a correção do estado mostrado.

### VI. Privacidade e Acesso sem Atrito

- Participantes DEVEM poder entrar em uma sala informando apenas um nome de exibição, sem
  cadastro, login ou e-mail.
- O sistema NÃO DEVE coletar nem armazenar dados pessoais além do necessário para a sessão
  (nome de exibição e votos da sala).
- Os dados das salas DEVEM ser efêmeros: DEVEM ser descartados após o encerramento ou um período
  de inatividade definido no plano.
- Identificadores e links de sala DEVEM ser gerados com aleatoriedade criptograficamente segura
  e com entropia suficiente para não serem adivinhados ou enumerados; IDs sequenciais ou
  previsíveis NÃO DEVEM ser usados.
- Logs NÃO DEVEM registrar nomes de participantes nem valores de voto.

**Justificativa**: o valor do produto está em começar a estimar em segundos. Guardar o mínimo
de dados reduz riscos e obrigações legais (como a LGPD), e links imprevisíveis protegem salas
de visitantes indesejados.

### VII. Código Legível e Consistente

- Todo código DEVE ser escrito em TypeScript com modo estrito (`strict: true`) habilitado; o uso
  de `any` NÃO DEVE ocorrer sem justificativa explícita em comentário.
- Lint e formatação DEVEM ser automáticos e verificados na integração contínua; código que
  falhe nessas verificações NÃO DEVE ser integrado.
- Nomes DEVEM ser claros e descritivos; componentes e funções DEVEM ser pequenos e ter
  responsabilidade única.
- Código, identificadores, comentários técnicos e mensagens de commit DEVEM estar em inglês.
- Textos da interface e documentação do produto DEVEM estar em português do Brasil.

**Justificativa**: consistência reduz o custo de leitura e revisão. Inglês no código facilita
colaboração e uso de ferramentas; português na interface atende ao público do produto.

## Restrições Técnicas

- A stack concreta (frameworks, transporte de tempo real, hospedagem, ferramentas de teste) DEVE
  ser definida em `/speckit.plan`.
- Toda escolha técnica do plano DEVE respeitar os princípios desta constituição, em especial:
  TypeScript estrito (VII), GSAP para animações de feedback (V), servidor como fonte da verdade com votos
  ocultos até a revelação (III), dados efêmeros (VI) e o mínimo de dependências (I).
- Quando uma escolha técnica entrar em tensão com um princípio, o plano DEVE registrar o
  conflito e a justificativa; sem isso, a escolha NÃO DEVE ser adotada.

## Fluxo de Desenvolvimento

- O desenvolvimento DEVE seguir Spec-Driven Development (SDD) com Spec Kit, nesta ordem:
  `/speckit.specify` → `/speckit.clarify` → `/speckit.plan` → `/speckit.tasks` →
  `/speckit.analyze` → `/speckit.implement`.
- A especificação (`spec.md`) DEVE passar por revisão humana e ser aprovada antes do plano.
- O plano (`plan.md`) DEVE passar por revisão humana e ser aprovado antes da implementação.
- A implementação NÃO DEVE começar enquanto `/speckit.analyze` apontar problemas críticos não
  resolvidos.
- As tarefas de teste das regras de negócio (Princípio II) DEVEM preceder as tarefas de
  implementação correspondentes em `tasks.md`.

## Governança

- Esta constituição prevalece sobre quaisquer outras práticas, convenções ou preferências do
  projeto. Em caso de conflito, vale o que está aqui.
- Emendas DEVEM ser propostas com justificativa por escrito, revisadas por uma pessoa e
  registradas neste arquivo, com atualização da versão e da data da última emenda.
- O versionamento DEVE seguir versionamento semântico:
  - **MAJOR**: remoção ou redefinição incompatível de princípios ou regras de governança.
  - **MINOR**: adição de princípio ou seção, ou ampliação relevante de orientações existentes.
  - **PATCH**: esclarecimentos, ajustes de redação e correções sem mudança de significado.
- Todo plano DEVE passar por uma checagem de conformidade (Constitution Check) antes da fase de
  pesquisa e novamente após o design, verificando cada um dos princípios I a VII. Violações
  DEVEM ser corrigidas ou justificadas em "Complexity Tracking".
- Revisões de código DEVEM verificar a conformidade com esta constituição.

**Versão**: 1.1.0 | **Ratificada em**: 2026-11-28 | **Última emenda**: 2026-11-28
