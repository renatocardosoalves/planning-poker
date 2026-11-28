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
    createRoom: "Criar sala",
  },
  room: {
    title: "Sala de estimativa",
    loading: "Carregando a sala…",
    notFound: "Esta sala não existe ou expirou.",
    expired: "Esta sala expirou.",
    full: "Esta sala está cheia.",
    createNewRoom: "Criar nova sala",
    nameLabel: "Seu nome",
    join: "Entrar na sala",
    copyLink: "Copiar link",
    linkCopied: "Link copiado.",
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
