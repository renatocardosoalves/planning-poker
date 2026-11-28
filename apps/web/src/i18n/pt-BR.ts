/**
 * Every user-facing text of the interface, in Brazilian Portuguese (FR-041).
 * Components never hard-code strings; ESLint's react/jsx-no-literals enforces it for JSX.
 */
import type { Card, ErrorCode, NumericCard } from "@planning-poker/domain";

export const texts = {
  appName: "Planning Poker",
  home: {
    title: "Planning Poker",
    intro: "Crie uma sala, compartilhe o link e estime as histórias com o seu time.",
    nameLabel: "Seu nome",
    nameHint: "É assim que o time vai ver você. De 1 a 30 caracteres.",
    createRoom: "Criar sala",
    creating: "Criando a sala…",
  },
  room: {
    title: "Sala de estimativa",
    loading: "Carregando a sala…",
    notFound: "Esta sala não existe ou expirou.",
    expired: "Esta sala expirou.",
    full: "Esta sala está cheia.",
    createNewRoom: "Criar nova sala",
    joinTitle: "Entrar na sala",
    joinIntro: "Informe só o seu nome. Não precisa de cadastro.",
    nameLabel: "Seu nome",
    join: "Entrar na sala",
    joining: "Entrando…",
    copyLink: "Copiar link",
    linkCopied: "Link copiado.",
    copyFailed: "Não foi possível copiar. Copie o endereço da barra do navegador.",
    waitingForStory: "Aguardando o facilitador cadastrar a primeira história.",
    firstStoryHint: "Cadastre a primeira história para começar a votação.",
    newStoryHint: "Não há histórias pendentes. Cadastre uma nova história para continuar.",
    waitingForNewStory: "Não há histórias pendentes. Aguardando o facilitador cadastrar outra.",
    showSummary: "Ver resumo parcial",
    hideSummary: "Ocultar resumo parcial",
    endedHeading: "Sessão encerrada",
    endedIntro: "A sala agora é somente leitura. Veja abaixo o resultado da sessão.",
  },
  participants: {
    title: "Participantes",
    heading: (count: number) => `Participantes (${String(count)})`,
    facilitator: "Facilitador",
    disconnected: "Desconectado",
    voted: "Já votou",
    notVoted: "Ainda não votou",
    you: "(você)",
  },
  story: {
    currentHeading: "História em estimativa",
    linkLabel: "Link da história (abre em nova aba): ",
    formHeading: "Nova história",
    titleLabel: "Título",
    titleHint: "Obrigatório, até 200 caracteres.",
    descriptionLabel: "Descrição (opcional)",
    descriptionHint: "Até 2.000 caracteres.",
    linkInputLabel: "Link (opcional)",
    linkHint: "Endereço completo começando com http:// ou https://.",
    submit: "Adicionar história",
    added: (title: string) => `História adicionada: ${title}.`,
    editHeading: "Editar história",
    save: "Salvar alterações",
    cancel: "Cancelar",
    updated: (title: string) => `História atualizada: ${title}.`,
    removed: (title: string) => `História removida: ${title}.`,
  },
  queue: {
    heading: (count: number) => `Histórias (${String(count)})`,
    empty: "Nenhuma história cadastrada ainda.",
    pending: "Pendente",
    current: "Em estimativa",
    estimated: (value: NumericCard) => `Estimada em ${String(value)}`,
    skipped: "Sem estimativa",
    edit: "Editar",
    remove: "Remover",
    editLabel: (title: string) => `Editar a história ${title}`,
    removeLabel: (title: string) => `Remover a história ${title}`,
  },
  deck: {
    legend: "Escolha sua carta",
    hint: "Seu voto fica oculto até a revelação. Você pode trocar de carta.",
    revealedHint: "Os votos foram revelados. Aguarde a próxima rodada para votar.",
    retract: "Retirar voto",
  },
  facilitator: {
    heading: "Ações do facilitador",
    reveal: "Revelar votos",
    reset: "Reiniciar rodada",
    finalize: "Registrar estimativa",
    skip: "Pular história",
    endSession: "Encerrar sessão",
    endHeading: "Encerrar a sessão?",
    endWarning: "Encerrar é irreversível: a sala fica somente leitura.",
    endConfirm: "Encerrar sessão",
    endCancel: "Cancelar",
    revealUnavailable: "Disponível quando houver pelo menos um voto.",
    votedCount: (count: number) =>
      count === 1 ? "1 pessoa já votou." : `${String(count)} pessoas já votaram.`,
  },
  result: {
    heading: "Resultado",
    cardsHeading: "Cartas reveladas",
    averageLabel: "Média",
    averageHint: "Só os votos numéricos entram na média; ? e ☕ ficam de fora.",
    distributionCaption: "Distribuição dos votos",
    cardColumn: "Carta",
    votesColumn: "Votos",
    voteCount: (count: number) => (count === 1 ? "1 voto" : `${String(count)} votos`),
    consensus: (value: NumericCard) => `Consenso em ${String(value)}`,
    noConsensus: "Sem consenso",
  },
  summary: {
    heading: "Resumo",
    storyColumn: "História",
    estimateColumn: "Estimativa",
    noEstimate: "Sem estimativa",
    total: "Total",
    empty: "Nenhuma história estimada ainda.",
    copy: "Copiar resumo",
    copied: "Resumo copiado.",
    copyFailed: "Não foi possível copiar. Selecione o resumo e copie manualmente.",
  },
  finalize: {
    heading: "Registrar estimativa final",
    legend: "Estimativa final",
    hint: "Escolha uma carta numérica do baralho.",
    suggested: (value: NumericCard) => `Sugestão: ${String(value)}.`,
    noSuggestion: "Sem sugestão: escolha uma carta, reinicie a rodada ou pule a história.",
    chooseCard: "Escolha uma carta para registrar a estimativa.",
    submit: "Registrar",
    reset: "Reiniciar rodada",
    skip: "Pular história",
    cancel: "Cancelar",
  },
  connection: {
    connected: "Conectado",
    reconnecting: "Reconectando…",
    disconnected: "Desconectado",
    retryNow: "Tentar agora",
  },
  genericError: "Algo deu errado. Tente de novo.",
} as const;

/** Message shown for each error code returned by the server. */
export const errorMessages: Readonly<Record<ErrorCode, string>> = {
  INVALID_PAYLOAD: "Não foi possível processar o pedido. Recarregue a página e tente de novo.",
  RATE_LIMITED: "Muitas ações em pouco tempo. Aguarde um instante e tente de novo.",
  SERVER_BUSY: "O servidor está no limite de salas. Tente de novo em alguns minutos.",
  ROOM_NOT_FOUND: "Esta sala não existe ou expirou.",
  ROOM_FULL: "Esta sala está cheia.",
  SESSION_ENDED: "A sessão foi encerrada. A sala agora é somente leitura.",
  NOT_JOINED: "Você ainda não entrou na sala.",
  NAME_REQUIRED: "Informe seu nome para entrar.",
  INVALID_NAME: "O nome deve ter de 1 a 30 caracteres.",
  NAME_TAKEN: "Já existe alguém com esse nome na sala. Escolha outro.",
  NOT_FACILITATOR: "Só o facilitador pode fazer isso.",
  INVALID_STORY: "O título deve ter de 1 a 200 caracteres e a descrição, até 2.000.",
  INVALID_LINK: "O link deve começar com http:// ou https:// e ter até 2.000 caracteres.",
  STORY_LIMIT: "A sala chegou ao limite de 50 histórias.",
  STORY_NOT_FOUND: "Esta história não existe mais.",
  STORY_NOT_EDITABLE: "Esta história não pode mais ser alterada.",
  NO_CURRENT_STORY: "Não há história em estimativa.",
  INVALID_CARD: "Essa carta não faz parte do baralho.",
  ROUND_REVEALED: "Os votos já foram revelados. Aguarde a próxima rodada.",
  ROUND_NOT_REVEALED: "Revele os votos antes de registrar a estimativa.",
  NO_VOTES: "Ninguém votou ainda.",
  INVALID_ESTIMATE: "Escolha uma carta numérica para a estimativa final.",
};

const averageFormat = new Intl.NumberFormat("pt-BR", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

/** Average with one decimal and a comma (4,3), or "—" when there are no numeric votes (R8). */
export function formatAverage(average: number | null): string {
  return average === null ? "—" : averageFormat.format(average);
}

/** Accessible name of each card (R19). */
export function cardLabel(card: Card): string {
  if (card === "?") return "Carta ? (não sei)";
  if (card === "☕") return "Carta ☕ (pausa)";
  return `Carta ${String(card)}`;
}

/**
 * Screen-reader announcements (contracts/socket-events.md, "Mapeamento de eventos para
 * anúncios"). Values come from the room:state already applied, never from the event.
 */
export const announcements = {
  participantJoined: (name: string) => `${name} entrou na sala.`,
  participantLeft: (name: string) => `${name} saiu da sala.`,
  facilitatorChanged: (name: string) => `${name} agora é o facilitador.`,
  storyStarted: (title: string) => `Nova história em estimativa: ${title}.`,
  votesRevealed: (average: number | null, consensus: NumericCard | null) =>
    `Votos revelados. Média ${formatAverage(average)}. ` +
    (consensus === null ? "Sem consenso." : `Consenso em ${String(consensus)}.`),
  roundReset: () => "Nova rodada iniciada. Vote novamente.",
  storyFinalized: (estimate: NumericCard) => `História estimada em ${String(estimate)}.`,
  storySkipped: () => "História pulada.",
  sessionEnded: () => "Sessão encerrada. Veja o resumo.",
  connection: (state: "connected" | "reconnecting" | "disconnected") =>
    `Conexão: ${texts.connection[state]}.`,
} as const;
