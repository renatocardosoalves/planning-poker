import { describe, expect, it } from "vitest";
import { applyCommand } from "../src/commands.js";
import type { Room } from "../src/room.js";
import { ANA, BETO, NOW, apply, expectAccepted, roomWithAnaAndBeto } from "./support/rooms.js";

const LATER = NOW + 30_000;

/** Ana (facilitator) and Beto, with a current story where both voted. */
function votedRoom(): Room {
  let room = apply(roomWithAnaAndBeto(), ANA, {
    type: "story:add",
    storyId: "s1",
    input: { title: "Login" },
  });
  room = apply(room, ANA, { type: "vote:cast", card: 3 });
  return apply(room, BETO, { type: "vote:cast", card: 5 });
}

function revealedRoom(): Room {
  return apply(votedRoom(), ANA, { type: "round:reveal" });
}

describe("round:reset (FR-022)", () => {
  it("is refused to anyone but the facilitator", () => {
    expect(applyCommand(votedRoom(), BETO, { type: "round:reset" }, LATER)).toEqual({
      ok: false,
      error: "NOT_FACILITATOR",
    });
  });

  it("is refused without a current story", () => {
    expect(applyCommand(roomWithAnaAndBeto(), ANA, { type: "round:reset" }, LATER)).toEqual({
      ok: false,
      error: "NO_CURRENT_STORY",
    });
  });

  it.each([
    ["voting", votedRoom],
    ["revealed", revealedRoom],
  ] as const)("starts a fresh round from a %s round and announces it", (_label, build) => {
    const room = build();

    const { room: next, events } = expectAccepted(
      applyCommand(room, ANA, { type: "round:reset" }, LATER),
    );

    expect(next.round).toEqual({
      storyId: "s1",
      number: 2,
      status: "voting",
      votes: new Map(),
      revealed: null,
    });
    expect(next.currentStoryId).toBe("s1");
    expect(next.stories).toBe(room.stories);
    expect(events).toEqual([{ type: "roundReset", roundNumber: 2 }]);
  });

  it("keeps counting rounds on every reset", () => {
    let room = revealedRoom();
    room = apply(room, ANA, { type: "round:reset" });
    const { room: next, events } = expectAccepted(
      applyCommand(room, ANA, { type: "round:reset" }, LATER),
    );
    expect(next.round?.number).toBe(3);
    expect(events).toEqual([{ type: "roundReset", roundNumber: 3 }]);
  });

  it("lets everyone vote again after the reset", () => {
    const room = apply(revealedRoom(), ANA, { type: "round:reset" });
    const next = apply(room, BETO, { type: "vote:cast", card: 8 });
    expect(next.round?.votes).toEqual(new Map([[BETO, 8]]));
  });

  it("counts as activity: version + 1 and lastActivityAt = now", () => {
    const room = revealedRoom();
    const { room: next } = expectAccepted(applyCommand(room, ANA, { type: "round:reset" }, LATER));
    expect(next.version).toBe(room.version + 1);
    expect(next.lastActivityAt).toBe(LATER);
  });
});
