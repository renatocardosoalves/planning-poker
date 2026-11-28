import { describe, expect, it } from "vitest";
import { applyCommand } from "../src/commands.js";
import { join } from "../src/presence.js";
import type { Room } from "../src/room.js";
import { ANA, BETO, NOW, apply, expectAccepted, roomWithAnaAndBeto } from "./support/rooms.js";

const CAIO = "participant-caio";
const LATER = NOW + 30_000;

/** Ana (facilitator), Beto and Caio, with a current story still open for votes. */
function votingRoom(): Room {
  const room = expectAccepted(
    join(roomWithAnaAndBeto(), {
      participantId: CAIO,
      token: "c".repeat(43),
      displayName: "Caio",
      now: NOW,
    }),
  ).room;
  return apply(room, ANA, { type: "story:add", storyId: "s1", input: { title: "Login" } });
}

function votedRoom(): Room {
  let room = votingRoom();
  room = apply(room, CAIO, { type: "vote:cast", card: "?" });
  room = apply(room, ANA, { type: "vote:cast", card: 3 });
  return apply(room, BETO, { type: "vote:cast", card: 5 });
}

describe("round:reveal (FR-014 to FR-017)", () => {
  it("is refused to anyone but the facilitator", () => {
    expect(applyCommand(votedRoom(), BETO, { type: "round:reveal" }, LATER)).toEqual({
      ok: false,
      error: "NOT_FACILITATOR",
    });
  });

  it("is refused without a current story", () => {
    expect(applyCommand(roomWithAnaAndBeto(), ANA, { type: "round:reveal" }, LATER)).toEqual({
      ok: false,
      error: "NO_CURRENT_STORY",
    });
  });

  it("is refused while nobody has voted (FR-015)", () => {
    expect(applyCommand(votingRoom(), ANA, { type: "round:reveal" }, LATER)).toEqual({
      ok: false,
      error: "NO_VOTES",
    });
  });

  it("is refused once the round is already revealed", () => {
    const revealed = apply(votedRoom(), ANA, { type: "round:reveal" });
    expect(applyCommand(revealed, ANA, { type: "round:reveal" }, LATER)).toEqual({
      ok: false,
      error: "ROUND_REVEALED",
    });
  });

  it("records every vote with the voter's name and the server-side result", () => {
    const { room, events } = expectAccepted(
      applyCommand(votedRoom(), ANA, { type: "round:reveal" }, LATER),
    );

    expect(room.round?.status).toBe("revealed");
    expect(room.round?.revealed).toEqual({
      // In list order (joinSeq), whatever the voting order.
      votes: [
        { participantId: ANA, displayName: "Ana", card: 3 },
        { participantId: BETO, displayName: "Beto", card: 5 },
        { participantId: CAIO, displayName: "Caio", card: "?" },
      ],
      result: {
        average: 4,
        distribution: [
          { card: 3, count: 1 },
          { card: 5, count: 1 },
          { card: "?", count: 1 },
        ],
        consensus: null,
        suggestedEstimate: 5,
      },
      revealedAt: LATER,
    });
    // The event announces the reveal and the consensus, never the votes themselves.
    expect(events).toEqual([{ type: "votesRevealed", roundNumber: 1, consensus: null }]);
  });

  it("announces the consensus value when there is one", () => {
    let room = votingRoom();
    for (const person of [ANA, BETO, CAIO]) {
      room = apply(room, person, { type: "vote:cast", card: 8 });
    }
    const { events } = expectAccepted(applyCommand(room, ANA, { type: "round:reveal" }, LATER));
    expect(events).toEqual([{ type: "votesRevealed", roundNumber: 1, consensus: 8 }]);
  });

  it("counts as activity: version + 1 and lastActivityAt = now", () => {
    const room = votedRoom();
    const { room: next } = expectAccepted(applyCommand(room, ANA, { type: "round:reveal" }, LATER));
    expect(next.version).toBe(room.version + 1);
    expect(next.lastActivityAt).toBe(LATER);
  });
});

describe("votes after the reveal (FR-016)", () => {
  const revealed = () => apply(votedRoom(), ANA, { type: "round:reveal" });

  it.each([{ type: "vote:cast", card: 8 } as const, { type: "vote:retract" } as const])(
    "refuses $type with ROUND_REVEALED",
    (command) => {
      expect(applyCommand(revealed(), BETO, command, LATER)).toEqual({
        ok: false,
        error: "ROUND_REVEALED",
      });
    },
  );

  it("does not let someone who joins after the reveal vote in this round", () => {
    const room = expectAccepted(
      join(revealed(), {
        participantId: "participant-duda",
        token: "d".repeat(43),
        displayName: "Duda",
        now: LATER,
      }),
    ).room;
    expect(applyCommand(room, "participant-duda", { type: "vote:cast", card: 2 }, LATER)).toEqual({
      ok: false,
      error: "ROUND_REVEALED",
    });
  });
});
