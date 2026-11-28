import { isCard, isNumericCard } from "./cards.js";
import type {
  Card,
  NumericCard,
  ParticipantId,
  RoomEvent,
  StoryId,
  StoryInput,
} from "./protocol.js";
import { computeRoundResult } from "./round-result.js";
import {
  domainError,
  MAX_STORIES,
  type DomainResult,
  type RevealedVote,
  type Round,
  type Room,
  type Story,
} from "./room.js";
import { validateStoryInput } from "./validation.js";

/** Commands sent by a participant (data-model.md, "Comandos do domínio"). */
export type Command =
  | { readonly type: "story:add"; readonly storyId: StoryId; readonly input: StoryInput }
  | { readonly type: "story:update"; readonly storyId: StoryId; readonly input: StoryInput }
  | { readonly type: "story:remove"; readonly storyId: StoryId }
  | { readonly type: "vote:cast"; readonly card: Card }
  | { readonly type: "vote:retract" }
  | { readonly type: "round:reveal" }
  | { readonly type: "round:reset" }
  | { readonly type: "story:finalize"; readonly estimate: NumericCard }
  | { readonly type: "story:skip" }
  | { readonly type: "session:end" };

export type CommandType = Command["type"];

/** FR-014: only the facilitator may run these. */
const FACILITATOR_COMMANDS: ReadonlySet<CommandType> = new Set<CommandType>([
  "story:add",
  "story:update",
  "story:remove",
  "round:reveal",
  "round:reset",
  "story:finalize",
  "story:skip",
  "session:end",
]);

export function isFacilitatorCommand(type: CommandType): boolean {
  return FACILITATOR_COMMANDS.has(type);
}

/** Every accepted command goes through here: a visible change bumps the version (R6). */
export function commit(room: Room, now: number): Room {
  return { ...room, version: room.version + 1, lastActivityAt: now };
}

/**
 * Applies a participant's command. Guards run first, in this order:
 * 1. an ended session rejects every write command (FR-028a);
 * 2. facilitator commands require the actor to be the facilitator; a vacant role rejects
 *    everyone (FR-014, FR-032a).
 * A rejected command returns the error and leaves the room untouched.
 */
export function applyCommand(
  room: Room,
  actorId: ParticipantId,
  command: Command,
  now: number,
): DomainResult {
  if (room.session === "ended") return domainError("SESSION_ENDED");
  if (isFacilitatorCommand(command.type) && room.facilitatorId !== actorId) {
    return domainError("NOT_FACILITATOR");
  }

  switch (command.type) {
    case "story:add":
      return addStory(room, command.storyId, command.input, now);
    case "vote:cast":
      return castVote(room, actorId, command.card, now);
    case "vote:retract":
      return retractVote(room, actorId, now);
    case "story:update":
      return updateStory(room, command.storyId, command.input, now);
    case "story:remove":
      return removeStory(room, command.storyId, now);
    case "round:reveal":
      return reveal(room, now);
    case "round:reset":
      return resetRound(room, now);
    case "story:finalize":
      return finalizeStory(room, command.estimate, now);
    case "story:skip":
      return skipStory(room, now);
    case "session:end":
      // FR-028: irreversible; the guard above refuses every later write (FR-028a).
      return accepted({ ...room, session: "ended" }, now, [{ type: "sessionEnded" }]);
  }
}

/** An accepted command: the new room goes through commit() (version and activity). */
function accepted(room: Room, now: number, events: readonly RoomEvent[] = []): DomainResult {
  return { ok: true, room: commit(room, now), events };
}

function newRound(storyId: StoryId): Round {
  return { storyId, number: 1, status: "voting", votes: new Map(), revealed: null };
}

/**
 * FR-008, FR-009, FR-010: the facilitator registers a story. With no current story, it becomes
 * the current one at once, with a fresh voting round (User Story 1, scenario 3).
 */
function addStory(room: Room, storyId: StoryId, input: StoryInput, now: number): DomainResult {
  if (room.stories.length >= MAX_STORIES) return domainError("STORY_LIMIT");
  const valid = validateStoryInput(input);
  if (!valid.ok) return domainError(valid.error);

  const becomesCurrent = room.currentStoryId === null;
  const story: Story = {
    id: storyId,
    ...valid.value,
    status: becomesCurrent ? "current" : "pending",
    finalEstimate: null,
  };
  const next: Room = { ...room, stories: [...room.stories, story] };
  if (!becomesCurrent) return accepted(next, now);
  return accepted({ ...next, currentStoryId: storyId, round: newRound(storyId) }, now, [
    { type: "storyStarted", storyId },
  ]);
}

function isInList(room: Room, participantId: ParticipantId): boolean {
  return room.participants.some((p) => p.id === participantId);
}

/**
 * FR-012: anyone in the list, the facilitator included (FR-006), picks or changes a card.
 * No event carries the card: other people only learn that a vote exists (FR-013).
 */
function castVote(room: Room, actorId: ParticipantId, card: Card, now: number): DomainResult {
  if (!isInList(room, actorId)) return domainError("NOT_JOINED");
  const { round } = room;
  if (round === null) return domainError("NO_CURRENT_STORY");
  if (round.status === "revealed") return domainError("ROUND_REVEALED");
  if (!isCard(card)) return domainError("INVALID_CARD");

  const votes = new Map(round.votes).set(actorId, card);
  return accepted({ ...room, round: { ...round, votes } }, now);
}

/** FR-012: the participant withdraws their vote. */
function retractVote(room: Room, actorId: ParticipantId, now: number): DomainResult {
  if (!isInList(room, actorId)) return domainError("NOT_JOINED");
  const { round } = room;
  if (round === null) return domainError("NO_CURRENT_STORY");
  if (round.status === "revealed") return domainError("ROUND_REVEALED");

  const votes = new Map(round.votes);
  votes.delete(actorId);
  return accepted({ ...room, round: { ...round, votes } }, now);
}

/**
 * FR-015, FR-017: the facilitator reveals a round with at least one vote. The state registered
 * at this moment is the result for everyone (edge case "Ações simultâneas"); names are copied
 * so the result stays readable if someone leaves. The event carries the consensus, not votes.
 */
function reveal(room: Room, now: number): DomainResult {
  const { round } = room;
  if (round === null) return domainError("NO_CURRENT_STORY");
  if (round.status === "revealed") return domainError("ROUND_REVEALED");
  if (round.votes.size === 0) return domainError("NO_VOTES");

  const votes: RevealedVote[] = [...room.participants]
    .sort((a, b) => a.joinSeq - b.joinSeq)
    .flatMap((participant) => {
      const card = round.votes.get(participant.id);
      return card === undefined
        ? []
        : [{ participantId: participant.id, displayName: participant.displayName, card }];
    });
  const result = computeRoundResult(votes.map((vote) => vote.card));

  return accepted(
    {
      ...room,
      round: { ...round, status: "revealed", revealed: { votes, result, revealedAt: now } },
    },
    now,
    [{ type: "votesRevealed", roundNumber: round.number, consensus: result.consensus }],
  );
}

/** FR-022: the facilitator starts a fresh round on the current story, from voting or revealed. */
function resetRound(room: Room, now: number): DomainResult {
  const { round } = room;
  if (round === null) return domainError("NO_CURRENT_STORY");
  const number = round.number + 1;
  return accepted(
    {
      ...room,
      round: { storyId: round.storyId, number, status: "voting", votes: new Map(), revealed: null },
    },
    now,
    [{ type: "roundReset", roundNumber: number }],
  );
}

/**
 * FR-025: the current story is settled; the first pending story, in registration order, becomes
 * current with a fresh round. With no pending story left, the room waits for a new one.
 */
function settleCurrent(
  room: Room,
  settled: Pick<Story, "status" | "finalEstimate">,
  event: RoomEvent,
  now: number,
): DomainResult {
  const nextId = room.stories.find((s) => s.status === "pending")?.id ?? null;
  const stories = room.stories.map((story): Story => {
    if (story.id === room.currentStoryId) return { ...story, ...settled };
    if (story.id === nextId) return { ...story, status: "current" };
    return story;
  });
  if (nextId === null) {
    return accepted({ ...room, stories, currentStoryId: null, round: null }, now, [event]);
  }
  return accepted({ ...room, stories, currentStoryId: nextId, round: newRound(nextId) }, now, [
    event,
    { type: "storyStarted", storyId: nextId },
  ]);
}

/** FR-023: the facilitator records a numeric card as the final estimate of a revealed round. */
function finalizeStory(room: Room, estimate: unknown, now: number): DomainResult {
  const { round } = room;
  if (round === null) return domainError("NO_CURRENT_STORY");
  if (round.status !== "revealed") return domainError("ROUND_NOT_REVEALED");
  if (!isCard(estimate) || !isNumericCard(estimate)) return domainError("INVALID_ESTIMATE");
  return settleCurrent(
    room,
    { status: "estimated", finalEstimate: estimate },
    { type: "storyFinalized", storyId: round.storyId, estimate },
    now,
  );
}

/** FR-024: the facilitator skips the current story, which stays without an estimate. */
function skipStory(room: Room, now: number): DomainResult {
  const { round } = room;
  if (round === null) return domainError("NO_CURRENT_STORY");
  return settleCurrent(
    room,
    { status: "skipped", finalEstimate: null },
    { type: "storySkipped", storyId: round.storyId },
    now,
  );
}

/** FR-009: pending and current stories can be edited, with the same rules as story:add. */
function updateStory(room: Room, storyId: StoryId, input: StoryInput, now: number): DomainResult {
  const story = room.stories.find((s) => s.id === storyId);
  if (story === undefined) return domainError("STORY_NOT_FOUND");
  if (story.status !== "pending" && story.status !== "current") {
    return domainError("STORY_NOT_EDITABLE");
  }
  const valid = validateStoryInput(input);
  if (!valid.ok) return domainError(valid.error);

  const stories = room.stories.map((s) => (s.id === storyId ? { ...s, ...valid.value } : s));
  return accepted({ ...room, stories }, now);
}

/** FR-009: only pending stories can be removed; the current one can only be skipped. */
function removeStory(room: Room, storyId: StoryId, now: number): DomainResult {
  const story = room.stories.find((s) => s.id === storyId);
  if (story === undefined) return domainError("STORY_NOT_FOUND");
  if (story.status !== "pending") return domainError("STORY_NOT_EDITABLE");
  return accepted({ ...room, stories: room.stories.filter((s) => s.id !== storyId) }, now);
}
