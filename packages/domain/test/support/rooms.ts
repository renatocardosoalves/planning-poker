import { applyCommand, type Command } from "../../src/commands.js";
import type { ParticipantId } from "../../src/protocol.js";
import {
  createRoom,
  type DomainError,
  type DomainResult,
  type Participant,
  type Room,
} from "../../src/room.js";

export const NOW = 1_700_000_000_000;
export const ANA = "participant-ana";
export const BETO = "participant-beto";

/** A room created by Ana (facilitator), with nobody else yet. */
export function roomWithAna(): Room {
  const created = createRoom({
    roomId: "r".repeat(22),
    participantId: ANA,
    token: "a".repeat(43),
    displayName: "Ana",
    now: NOW,
  });
  if (!created.ok) throw new Error(`fixture failed: ${created.error}`);
  return created.room;
}

/** A room created by Ana (facilitator) with Beto already in the list. */
export function roomWithAnaAndBeto(): Room {
  const room = roomWithAna();
  const beto: Participant = {
    id: BETO,
    token: "b".repeat(43),
    displayName: "Beto",
    joinSeq: 2,
    connectionCount: 1,
    disconnectedAt: null,
  };
  return { ...room, participants: [...room.participants, beto], nextJoinSeq: 3 };
}

/** Narrows a result to its accepted branch, failing the test otherwise. */
export function expectAccepted<R extends DomainResult | DomainError>(
  result: R,
): Extract<R, { ok: true }> {
  if (!result.ok) throw new Error(`expected the command to be accepted, got ${result.error}`);
  return result as Extract<R, { ok: true }>;
}

/** Applies a command that must be accepted and returns the new room. */
export function apply(room: Room, actorId: ParticipantId, command: Command, now = NOW): Room {
  return expectAccepted(applyCommand(room, actorId, command, now)).room;
}
