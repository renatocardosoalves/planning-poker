/**
 * Contract: Socket.IO events between apps/web and apps/server.
 *
 * Source of truth for the wire protocol of feature 001-planning-poker-mvp.
 * Copied verbatim from specs/001-planning-poker-mvp/contracts/socket-events.ts
 * (types only, no runtime dependencies). Used as the generic parameters
 * of `Server<ClientToServerEvents, ServerToClientEvents, never, SocketData>`
 * and `Socket<ServerToClientEvents, ClientToServerEvents>`.
 *
 * Rules (see socket-events.md):
 * - Every client→server event carries an acknowledgement callback (`Ack<T>`).
 * - After every accepted command the server emits `room:state` to every socket
 *   in the room, each with a view filtered for that viewer.
 * - No vote value of another participant is ever present before reveal.
 */

// ───────────────────────── Domain primitives ─────────────────────────

export type NumericCard = 0 | 1 | 2 | 3 | 5 | 8 | 13 | 21;
export type Card = NumericCard | "?" | "☕";

export type RoomId = string; // 22 chars base64url, 128-bit
export type ParticipantId = string; // UUID, public within the room
export type StoryId = string; // UUID
export type IdentityToken = string; // 43 chars base64url, 256-bit, secret

// ───────────────────────── Acknowledgements ─────────────────────────

export type ErrorCode =
  | "INVALID_PAYLOAD"
  | "RATE_LIMITED"
  | "SERVER_BUSY"
  | "ROOM_NOT_FOUND"
  | "ROOM_FULL"
  | "SESSION_ENDED"
  | "NOT_JOINED"
  | "NAME_REQUIRED"
  | "INVALID_NAME"
  | "NAME_TAKEN"
  | "NOT_FACILITATOR"
  | "INVALID_STORY"
  | "INVALID_LINK"
  | "STORY_LIMIT"
  | "STORY_NOT_FOUND"
  | "STORY_NOT_EDITABLE"
  | "NO_CURRENT_STORY"
  | "INVALID_CARD"
  | "ROUND_REVEALED"
  | "ROUND_NOT_REVEALED"
  | "NO_VOTES"
  | "INVALID_ESTIMATE";

export type AckResult<T = void> =
  // eslint-disable-next-line @typescript-eslint/no-invalid-void-type -- contract type: `void` marks acks without a payload.
  (T extends void ? { ok: true } : { ok: true } & T) | { ok: false; error: ErrorCode };

export type Ack<T = void> = (result: AckResult<T>) => void;

// ───────────────────────── Views (server → client) ─────────────────────────

export type SessionStatus = "active" | "ended";
export type RoundStatus = "voting" | "revealed";
export type StoryStatus = "pending" | "current" | "estimated" | "skipped";

export interface ParticipantView {
  id: ParticipantId;
  displayName: string;
  isFacilitator: boolean;
  connected: boolean;
  /** Only meaningful while round.status === "voting"; false otherwise. */
  hasVoted: boolean;
}

/**
 * Light entry of the story list. Description and link are intentionally left out
 * to keep the worst-case snapshot small; see CurrentStoryView and `story:get`.
 */
export interface StoryView {
  id: StoryId;
  title: string;
  status: StoryStatus;
  finalEstimate: NumericCard | null;
}

/** Full details of one story: the current one (in RoomView) or one fetched with `story:get`. */
export interface StoryDetailsView {
  id: StoryId;
  title: string;
  description: string | null;
  link: string | null; // always http(s)
}

export type CurrentStoryView = StoryDetailsView;

export interface RevealedVoteView {
  participantId: ParticipantId;
  displayName: string;
  card: Card;
}

export interface RoundResultView {
  /** Exact mean of numeric votes; null when there are none. UI formats to 1 decimal (pt-BR). */
  average: number | null;
  /** Deck order, only cards with count > 0. */
  distribution: { card: Card; count: number }[];
  /** ≥ 2 numeric votes, all equal; "?" and "☕" do not prevent it. */
  consensus: NumericCard | null;
  /** consensus ?? nearest numeric card to average (tie → higher); null without numeric votes. */
  suggestedEstimate: NumericCard | null;
}

export type RoundView =
  | { status: "voting"; number: number; votedCount: number }
  | {
      status: "revealed";
      number: number;
      votes: RevealedVoteView[];
      result: RoundResultView;
    };

export interface SummaryView {
  items: { storyId: StoryId; title: string; finalEstimate: NumericCard | null }[];
  /** Sum of numeric final estimates. */
  total: number;
}

export interface MeView {
  participantId: ParticipantId;
  isFacilitator: boolean;
  /** The viewer's own vote in the current round, only while voting. */
  vote: Card | null;
}

export interface RoomView {
  roomId: RoomId;
  /** Monotonic; clients MUST ignore a view whose version ≤ the last applied one. */
  version: number;
  session: SessionStatus;
  /** null for read-only visitors of an ended session. */
  me: MeView | null;
  /** Ordered by join order (joinSeq). */
  participants: ParticipantView[];
  facilitatorId: ParticipantId | null;
  /** Light list (no description/link), in registration order. */
  stories: StoryView[];
  /** The only story whose description and link are sent in the snapshot. */
  currentStory: CurrentStoryView | null;
  /** null when there is no current story. */
  round: RoundView | null;
  summary: SummaryView;
}

// ───────────────────────── Domain events (server → client) ─────────────────────────
// Used only for screen-reader announcements and feedback animations.
// They never carry vote values; results are read from the next room:state.

export type RoomEvent =
  | { type: "participantJoined"; participantId: ParticipantId; displayName: string }
  | { type: "participantLeft"; participantId: ParticipantId; displayName: string }
  | { type: "participantDisconnected"; participantId: ParticipantId }
  | { type: "participantReconnected"; participantId: ParticipantId }
  | { type: "facilitatorChanged"; participantId: ParticipantId; displayName: string }
  | { type: "storyStarted"; storyId: StoryId }
  | { type: "votesRevealed"; roundNumber: number; consensus: NumericCard | null }
  | { type: "roundReset"; roundNumber: number }
  | { type: "storyFinalized"; storyId: StoryId; estimate: NumericCard }
  | { type: "storySkipped"; storyId: StoryId }
  | { type: "sessionEnded" };

// ───────────────────────── Payloads (client → server) ─────────────────────────

export interface StoryInput {
  title: string; // 1–200 chars after trim
  description?: string | null; // ≤ 2000 chars
  link?: string | null; // absolute http(s) URL, ≤ 2000 chars
}

export type PeekStatus = "open" | "full" | "ended" | "not_found";

export interface JoinResult {
  /** Present when the caller is (or became) a participant; absent for read-only visitors. */
  token?: IdentityToken;
  view: RoomView;
}

// ───────────────────────── Event maps ─────────────────────────

export interface ClientToServerEvents {
  /** Create a room; the caller becomes facilitator (FR-001, FR-002). */
  "room:create": (
    payload: { displayName: string },
    ack: Ack<{ roomId: RoomId; token: IdentityToken; view: RoomView }>,
  ) => void;

  /** Check a room before showing the name form (edge cases: invalid/expired/full/ended). */
  "room:peek": (payload: { roomId: RoomId }, ack: Ack<{ status: PeekStatus }>) => void;

  /**
   * Join or rejoin (FR-003, FR-030, FR-031). Called on every (re)connect.
   * - token known & in list → restores name, role, vote.
   * - token known & removed → auto rejoin with last name if free, else NAME_TAKEN
   *   (client then retries with displayName).
   * - no/unknown token → requires displayName, else NAME_REQUIRED.
   * - session ended → read-only view, no token, no displayName required.
   */
  "room:join": (
    payload: { roomId: RoomId; token?: IdentityToken; displayName?: string },
    ack: Ack<JoinResult>,
  ) => void;

  // Facilitator — stories (FR-008, FR-009)
  "story:add": (payload: StoryInput, ack: Ack<{ storyId: StoryId }>) => void;
  "story:update": (payload: { storyId: StoryId } & StoryInput, ack: Ack) => void;
  "story:remove": (payload: { storyId: StoryId }, ack: Ack) => void;
  /**
   * Read-only query (facilitator only): full details of one story, used to edit a
   * pending story. Does not change state, emits no room:state.
   */
  "story:get": (payload: { storyId: StoryId }, ack: Ack<{ story: StoryDetailsView }>) => void;

  // Any participant — voting (FR-012)
  "vote:cast": (payload: { card: Card }, ack: Ack) => void;
  "vote:retract": (payload: Record<string, never>, ack: Ack) => void;

  // Facilitator — round & flow (FR-014 … FR-025, FR-028a)
  "round:reveal": (payload: Record<string, never>, ack: Ack) => void;
  "round:reset": (payload: Record<string, never>, ack: Ack) => void;
  "story:finalize": (payload: { estimate: NumericCard }, ack: Ack) => void;
  "story:skip": (payload: Record<string, never>, ack: Ack) => void;
  "session:end": (payload: Record<string, never>, ack: Ack) => void;
}

export interface ServerToClientEvents {
  /** Full filtered snapshot after every accepted change. */
  "room:state": (view: RoomView) => void;
  /**
   * Announcement / animation trigger. Emitted right after the room:state that
   * contains the change, so the state is applied before any animation (Principle V).
   */
  "room:event": (event: RoomEvent) => void;
  /** Room discarded (inactivity) while connected; client clears token and shows "sala expirada". */
  "room:expired": () => void;
}

/** Per-socket server data (never sent to clients). */
export interface SocketData {
  roomId?: RoomId;
  participantId?: ParticipantId;
}
