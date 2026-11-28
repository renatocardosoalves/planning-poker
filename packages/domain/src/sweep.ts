/**
 * Time-based rules of a room, run by the server's single sweeper (R6, R7). Pure: the server only
 * schedules it and passes the current time.
 */
import type { ParticipantId, RoomEvent } from "./protocol.js";
import type { FormerMember, Participant, Room, Round } from "./room.js";

export interface SweepOptions {
  /** FR-032: how long a disconnected person stays in the list (120 s). */
  readonly graceMs: number;
  /** FR-040: how long a room lives without activity (12 h). */
  readonly idleTtlMs: number;
}

export interface SweepResult {
  /** The same object when nothing changed, so the caller can skip the broadcast. */
  readonly room: Room;
  readonly events: readonly RoomEvent[];
  /** The room had no activity for idleTtlMs: the server discards it. */
  readonly expired: boolean;
}

function isPastGrace(participant: Participant, now: number, graceMs: number): boolean {
  return (
    participant.connectionCount === 0 &&
    participant.disconnectedAt !== null &&
    participant.disconnectedAt + graceMs <= now
  );
}

/** FR-032: the hidden votes of removed people are dropped; revealed votes stay as they are. */
function withoutVotesOf(round: Round | null, removed: ReadonlySet<ParticipantId>): Round | null {
  if (round?.status !== "voting") return round;
  if (![...round.votes.keys()].some((id) => removed.has(id))) return round;
  const votes = new Map([...round.votes].filter(([id]) => !removed.has(id)));
  return { ...round, votes };
}

/**
 * 1. removes people disconnected for graceMs or more (`disconnectedAt + graceMs <= now`), keeping
 *    their token and last name for re-entry (FR-031) and dropping their hidden vote;
 * 2. if the facilitator was removed, gives the role to the connected person with the lowest
 *    joinSeq, or leaves it vacant when nobody is connected (FR-032a, R7);
 * 3. reports whether the room had no activity for idleTtlMs (FR-040), ended sessions included.
 *
 * An ended session is a read-only record: its list is no longer swept, only its expiration.
 * Removals are not activity, so lastActivityAt does not move.
 */
export function sweep(room: Room, now: number, options: SweepOptions): SweepResult {
  const expired = room.lastActivityAt + options.idleTtlMs <= now;
  if (room.session === "ended") return { room, events: [], expired };

  const leaving = room.participants
    .filter((p) => isPastGrace(p, now, options.graceMs))
    .sort((a, b) => a.joinSeq - b.joinSeq);
  if (leaving.length === 0) return { room, events: [], expired };

  const removedIds = new Set(leaving.map((p) => p.id));
  const participants = room.participants.filter((p) => !removedIds.has(p.id));
  const formerMembers = new Map<string, FormerMember>(room.formerMembers);
  for (const person of leaving) {
    formerMembers.set(person.token, { lastDisplayName: person.displayName });
  }
  const events: RoomEvent[] = leaving.map((person) => ({
    type: "participantLeft",
    participantId: person.id,
    displayName: person.displayName,
  }));

  let { facilitatorId } = room;
  if (facilitatorId !== null && removedIds.has(facilitatorId)) {
    const successor = participants
      .filter((p) => p.connectionCount > 0)
      .sort((a, b) => a.joinSeq - b.joinSeq)[0];
    facilitatorId = successor?.id ?? null;
    if (successor !== undefined) {
      events.push({
        type: "facilitatorChanged",
        participantId: successor.id,
        displayName: successor.displayName,
      });
    }
  }

  return {
    room: {
      ...room,
      participants,
      formerMembers,
      facilitatorId,
      round: withoutVotesOf(room.round, removedIds),
      version: room.version + 1,
    },
    events,
    expired,
  };
}
