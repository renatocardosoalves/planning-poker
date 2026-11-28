import { describe, expect, it } from "vitest";
import { createRoom } from "../src/room.js";

const NOW = 1_700_000_000_000;
const params = {
  roomId: "r".repeat(22),
  participantId: "participant-ana",
  token: "t".repeat(43),
  displayName: "Ana",
  now: NOW,
};

describe("createRoom (FR-001)", () => {
  it("creates an active room with the creator as facilitator", () => {
    const result = createRoom(params);
    if (!result.ok) throw new Error(`unexpected error ${result.error}`);
    const { room } = result;

    expect(room).toEqual({
      id: params.roomId,
      createdAt: NOW,
      lastActivityAt: NOW,
      session: "active",
      facilitatorId: "participant-ana",
      participants: [
        {
          id: "participant-ana",
          token: params.token,
          displayName: "Ana",
          joinSeq: 1,
          connectionCount: 1,
          disconnectedAt: null,
        },
      ],
      formerMembers: new Map(),
      nextJoinSeq: 2,
      stories: [],
      currentStoryId: null,
      round: null,
      version: 1,
    });
  });

  it("stores the trimmed display name", () => {
    const result = createRoom({ ...params, displayName: "  Ana  " });
    expect(result.ok && result.room.participants[0]?.displayName).toBe("Ana");
  });

  it.each(["", "   ", "a".repeat(31)])("rejects the name %j with INVALID_NAME", (displayName) => {
    expect(createRoom({ ...params, displayName })).toEqual({ ok: false, error: "INVALID_NAME" });
  });
});
