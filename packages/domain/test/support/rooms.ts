import { createRoom, type Participant, type Room } from "../../src/room.js";

export const NOW = 1_700_000_000_000;
export const ANA = "participant-ana";
export const BETO = "participant-beto";

/** A room created by Ana (facilitator) with Beto already in the list. */
export function roomWithAnaAndBeto(): Room {
  const created = createRoom({
    roomId: "r".repeat(22),
    participantId: ANA,
    token: "a".repeat(43),
    displayName: "Ana",
    now: NOW,
  });
  if (!created.ok) throw new Error(`fixture failed: ${created.error}`);

  const beto: Participant = {
    id: BETO,
    token: "b".repeat(43),
    displayName: "Beto",
    joinSeq: 2,
    connectionCount: 1,
    disconnectedAt: null,
  };
  return {
    ...created.room,
    participants: [...created.room.participants, beto],
    nextJoinSeq: 3,
  };
}
