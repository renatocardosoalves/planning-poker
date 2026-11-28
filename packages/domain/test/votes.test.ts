import { describe, expect, it } from "vitest";
import { applyCommand } from "../src/commands.js";
import { join } from "../src/presence.js";
import type { Room } from "../src/room.js";
import { ANA, BETO, NOW, apply, expectAccepted, roomWithAnaAndBeto } from "./support/rooms.js";

const LATER = NOW + 20_000;

function roomWithCurrentStory(): Room {
  return apply(roomWithAnaAndBeto(), ANA, {
    type: "story:add",
    storyId: "s1",
    input: { title: "Login com e-mail" },
  });
}

function votesOf(room: Room): Record<string, unknown> {
  return Object.fromEntries(room.round?.votes ?? []);
}

describe("vote:cast and vote:retract (FR-011, FR-012)", () => {
  it.each([{ type: "vote:cast", card: 5 } as const, { type: "vote:retract" } as const])(
    "refuses $type without a current story with NO_CURRENT_STORY",
    (command) => {
      expect(applyCommand(roomWithAnaAndBeto(), BETO, command, LATER)).toEqual({
        ok: false,
        error: "NO_CURRENT_STORY",
      });
    },
  );

  it.each([4, "5", 34, null, "coffee"])("refuses the card %j with INVALID_CARD", (card) => {
    const command = { type: "vote:cast", card } as unknown as { type: "vote:cast"; card: 5 };
    expect(applyCommand(roomWithCurrentStory(), BETO, command, LATER)).toEqual({
      ok: false,
      error: "INVALID_CARD",
    });
  });

  it("records the actor's vote without revealing it in any event", () => {
    const { room, events } = expectAccepted(
      applyCommand(roomWithCurrentStory(), BETO, { type: "vote:cast", card: 5 }, LATER),
    );
    expect(votesOf(room)).toEqual({ [BETO]: 5 });
    expect(events).toEqual([]);
  });

  it("lets the facilitator vote like anyone else (FR-006)", () => {
    const room = apply(roomWithCurrentStory(), ANA, { type: "vote:cast", card: 3 });
    expect(votesOf(room)).toEqual({ [ANA]: 3 });
  });

  it("replaces a previous vote: at most one vote per participant", () => {
    let room = apply(roomWithCurrentStory(), BETO, { type: "vote:cast", card: 5 });
    room = apply(room, BETO, { type: "vote:cast", card: "?" });
    expect(votesOf(room)).toEqual({ [BETO]: "?" });
  });

  it("removes the vote on vote:retract, keeping the others", () => {
    let room = apply(roomWithCurrentStory(), ANA, { type: "vote:cast", card: 3 });
    room = apply(room, BETO, { type: "vote:cast", card: 8 });

    const { room: next, events } = expectAccepted(
      applyCommand(room, BETO, { type: "vote:retract" }, LATER),
    );

    expect(votesOf(next)).toEqual({ [ANA]: 3 });
    expect(events).toEqual([]);
  });

  it("lets someone who joins during voting vote in the current round", () => {
    const joined = expectAccepted(
      join(roomWithCurrentStory(), {
        participantId: "participant-caio",
        token: "c".repeat(43),
        displayName: "Caio",
        now: LATER,
      }),
    ).room;

    const room = apply(joined, "participant-caio", { type: "vote:cast", card: "☕" });

    expect(votesOf(room)).toEqual({ "participant-caio": "☕" });
  });

  it("refuses votes from someone who is not in the list with NOT_JOINED", () => {
    expect(
      applyCommand(roomWithCurrentStory(), "nobody", { type: "vote:cast", card: 5 }, LATER),
    ).toEqual({ ok: false, error: "NOT_JOINED" });
  });

  it.each([{ type: "vote:cast", card: 13 } as const, { type: "vote:retract" } as const])(
    "counts $type as activity: version + 1 and lastActivityAt = now",
    (command) => {
      const room = roomWithCurrentStory();
      const { room: next } = expectAccepted(applyCommand(room, BETO, command, LATER));
      expect(next.version).toBe(room.version + 1);
      expect(next.lastActivityAt).toBe(LATER);
    },
  );
});
