/**
 * Room state held in server memory (see specs/001-planning-poker-mvp/data-model.md).
 * All structures are immutable: every command returns a new Room.
 */
import type {
  Card,
  ErrorCode,
  IdentityToken,
  NumericCard,
  ParticipantId,
  RoomEvent,
  RoomId,
  RoundResultView,
  RoundStatus,
  SessionStatus,
  StoryId,
  StoryStatus,
} from "./protocol.js";
import { validateDisplayName } from "./validation.js";

export interface Participant {
  readonly id: ParticipantId;
  /** 256-bit secret; never appears in views or logs. */
  readonly token: IdentityToken;
  /** 1 to 30 characters after trimming (FR-003). */
  readonly displayName: string;
  /** Order of entry into the list; defines the facilitator's successor (R7). */
  readonly joinSeq: number;
  /** Active sockets of this identity (several tabs). Connected ⇔ > 0. */
  readonly connectionCount: number;
  /** Set when connectionCount reaches 0, cleared on reconnection. */
  readonly disconnectedAt: number | null;
}

/** Someone who left the list; kept for automatic re-entry (FR-031). No role, no vote. */
export interface FormerMember {
  readonly lastDisplayName: string;
}

export interface Story {
  readonly id: StoryId;
  /** Required, 1 to 200 characters (FR-008). */
  readonly title: string;
  /** Up to 2,000 characters. */
  readonly description: string | null;
  /** Absolute http(s) URL of up to 2,000 characters. */
  readonly link: string | null;
  readonly status: StoryStatus;
  /** Only set when status is "estimated". */
  readonly finalEstimate: NumericCard | null;
}

export interface RevealedVote {
  readonly participantId: ParticipantId;
  /** Copied at reveal time, so the result stays readable if the person leaves. */
  readonly displayName: string;
  readonly card: Card;
}

export type RoundResult = RoundResultView;

export interface RevealedRound {
  readonly votes: readonly RevealedVote[];
  readonly result: RoundResult;
  readonly revealedAt: number;
}

export interface Round {
  readonly storyId: StoryId;
  /** 1, 2, 3… incremented on every round:reset. */
  readonly number: number;
  readonly status: RoundStatus;
  /** At most one vote per participant (FR-012). */
  readonly votes: ReadonlyMap<ParticipantId, Card>;
  readonly revealed: RevealedRound | null;
}

/**
 * Invariants:
 * - facilitatorId, when not null, points to a participant in the list;
 * - currentStoryId !== null ⇔ round !== null, and the current story has status "current";
 * - at most one story has status "current";
 * - display names in the list are unique, case-insensitively (FR-004);
 * - with session "ended", no write command is accepted.
 */
export interface Room {
  /** 22 base64url characters, 128 bits (FR-002); the key of the /r/<id> link. */
  readonly id: RoomId;
  readonly createdAt: number;
  /** Updated on every accepted command, entry or reconnection (R6). */
  readonly lastActivityAt: number;
  /** "ended" is irreversible (FR-028a). */
  readonly session: SessionStatus;
  /** null only while the role is vacant (FR-032a). */
  readonly facilitatorId: ParticipantId | null;
  /** Up to 30 people (FR-007). */
  readonly participants: readonly Participant[];
  readonly formerMembers: ReadonlyMap<IdentityToken, FormerMember>;
  readonly nextJoinSeq: number;
  /** In registration order, up to 50 (R15). */
  readonly stories: readonly Story[];
  readonly currentStoryId: StoryId | null;
  readonly round: Round | null;
  /** Incremented on every visible change; sent in every snapshot. */
  readonly version: number;
}

/** FR-007: at most 30 people in the list. */
export const MAX_PARTICIPANTS = 30;
/** R15: at most 50 stories per room. */
export const MAX_STORIES = 50;

export interface DomainError {
  readonly ok: false;
  readonly error: ErrorCode;
}

export type DomainResult =
  { readonly ok: true; readonly room: Room; readonly events: readonly RoomEvent[] } | DomainError;

export function domainError(error: ErrorCode): DomainError {
  return { ok: false, error };
}

export interface CreateRoomParams {
  readonly roomId: RoomId;
  readonly participantId: ParticipantId;
  readonly token: IdentityToken;
  readonly displayName: string;
  readonly now: number;
}

/** FR-001: any visitor creates a room and becomes its facilitator. */
export function createRoom(
  params: CreateRoomParams,
): { readonly ok: true; readonly room: Room } | DomainError {
  const name = validateDisplayName(params.displayName);
  if (!name.ok) return domainError(name.error);

  const creator: Participant = {
    id: params.participantId,
    token: params.token,
    displayName: name.value,
    joinSeq: 1,
    connectionCount: 1,
    disconnectedAt: null,
  };

  return {
    ok: true,
    room: {
      id: params.roomId,
      createdAt: params.now,
      lastActivityAt: params.now,
      session: "active",
      facilitatorId: creator.id,
      participants: [creator],
      formerMembers: new Map(),
      nextJoinSeq: 2,
      stories: [],
      currentStoryId: null,
      round: null,
      version: 1,
    },
  };
}
