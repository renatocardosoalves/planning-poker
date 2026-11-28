import { describe, expect, it } from "vitest";
import { applyCommand, commit, type Command } from "../src/commands.js";
import type { Room } from "../src/room.js";
import { ANA, BETO, NOW, roomWithAnaAndBeto } from "./support/rooms.js";

const LATER = NOW + 60_000;

const facilitatorCommands: readonly Command[] = [
  { type: "story:add", storyId: "story-1", input: { title: "Login com e-mail" } },
  { type: "story:update", storyId: "story-1", input: { title: "Login" } },
  { type: "story:remove", storyId: "story-1" },
  { type: "round:reveal" },
  { type: "round:reset" },
  { type: "story:finalize", estimate: 5 },
  { type: "story:skip" },
  { type: "session:end" },
];

const writeCommands: readonly Command[] = [
  ...facilitatorCommands,
  { type: "vote:cast", card: 5 },
  { type: "vote:retract" },
];

function expectUnchanged(before: Room, after: Room): void {
  expect(after).toEqual(before);
  expect(after.version).toBe(before.version);
  expect(after.lastActivityAt).toBe(before.lastActivityAt);
}

describe("applyCommand guards", () => {
  describe("NOT_FACILITATOR (FR-014)", () => {
    it.each(facilitatorCommands.map((command) => [command.type, command] as const))(
      "rejects %s from a participant who is not the facilitator",
      (_type, command) => {
        const room = roomWithAnaAndBeto();
        expect(applyCommand(room, BETO, command, LATER)).toEqual({
          ok: false,
          error: "NOT_FACILITATOR",
        });
      },
    );

    it.each(facilitatorCommands.map((command) => [command.type, command] as const))(
      "rejects %s from anyone while the role is vacant, even the original facilitator (FR-032a)",
      (_type, command) => {
        const room: Room = { ...roomWithAnaAndBeto(), facilitatorId: null };
        for (const actor of [ANA, BETO]) {
          expect(applyCommand(room, actor, command, LATER)).toEqual({
            ok: false,
            error: "NOT_FACILITATOR",
          });
        }
      },
    );
  });

  describe("SESSION_ENDED (FR-028a)", () => {
    it.each(writeCommands.map((command) => [command.type, command] as const))(
      "rejects %s from any actor, including the facilitator, once the session has ended",
      (_type, command) => {
        const room: Room = { ...roomWithAnaAndBeto(), session: "ended" };
        for (const actor of [ANA, BETO]) {
          expect(applyCommand(room, actor, command, LATER)).toEqual({
            ok: false,
            error: "SESSION_ENDED",
          });
        }
      },
    );

    it("takes precedence over NOT_FACILITATOR", () => {
      const ended: Room = { ...roomWithAnaAndBeto(), session: "ended" };
      const vacant: Room = { ...ended, facilitatorId: null };
      expect(applyCommand(ended, BETO, { type: "round:reveal" }, LATER)).toEqual({
        ok: false,
        error: "SESSION_ENDED",
      });
      expect(applyCommand(vacant, ANA, { type: "session:end" }, LATER)).toEqual({
        ok: false,
        error: "SESSION_ENDED",
      });
    });
  });

  it("leaves the room, its version and lastActivityAt untouched when a command is rejected", () => {
    // The fixture is deterministic, so a fresh copy is the "before" state.
    const room = roomWithAnaAndBeto();
    const ended: Room = { ...roomWithAnaAndBeto(), session: "ended" };

    const rejected = [
      applyCommand(room, BETO, { type: "round:reveal" }, LATER),
      applyCommand(ended, ANA, { type: "vote:cast", card: 5 }, LATER),
    ];

    for (const result of rejected) {
      expect(result.ok).toBe(false);
      expect(result).not.toHaveProperty("room");
    }
    expectUnchanged(roomWithAnaAndBeto(), room);
    expectUnchanged({ ...roomWithAnaAndBeto(), session: "ended" }, ended);
  });
});

describe("commit", () => {
  it("increments the version and records the activity time, changing nothing else", () => {
    const room = roomWithAnaAndBeto();
    const before = roomWithAnaAndBeto();

    const committed = commit(room, LATER);

    expect(committed).toEqual({ ...before, version: before.version + 1, lastActivityAt: LATER });
    expectUnchanged(before, room);
  });
});
