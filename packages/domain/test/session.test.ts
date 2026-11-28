import { describe, expect, it } from "vitest";
import { applyCommand, type Command } from "../src/commands.js";
import type { Room } from "../src/room.js";
import { getStoryDetails } from "../src/stories.js";
import { toRoomView } from "../src/view.js";
import { ANA, BETO, NOW, apply, expectAccepted, roomWithAnaAndBeto } from "./support/rooms.js";

const LATER = NOW + 60_000;

/** Login estimated in 5 and Cadastro current, with Ana's vote cast. */
function roomInProgress(): Room {
  let room = roomWithAnaAndBeto();
  room = apply(room, ANA, { type: "story:add", storyId: "s1", input: { title: "Login" } });
  room = apply(room, ANA, { type: "story:add", storyId: "s2", input: { title: "Cadastro" } });
  room = apply(room, ANA, { type: "vote:cast", card: 5 });
  room = apply(room, ANA, { type: "round:reveal" });
  room = apply(room, ANA, { type: "story:finalize", estimate: 5 });
  return apply(room, ANA, { type: "vote:cast", card: 3 });
}

function endedRoom(): Room {
  return apply(roomInProgress(), ANA, { type: "session:end" });
}

describe("session:end (FR-028, FR-028a)", () => {
  it("is refused to anyone but the facilitator", () => {
    expect(applyCommand(roomInProgress(), BETO, { type: "session:end" }, LATER)).toEqual({
      ok: false,
      error: "NOT_FACILITATOR",
    });
  });

  it("ends the session, announces it and counts as activity", () => {
    const room = roomInProgress();
    const { room: next, events } = expectAccepted(
      applyCommand(room, ANA, { type: "session:end" }, LATER),
    );
    expect(next.session).toBe("ended");
    expect(events).toEqual([{ type: "sessionEnded" }]);
    expect(next.version).toBe(room.version + 1);
    expect(next.lastActivityAt).toBe(LATER);
  });

  const writes: readonly [string, Command][] = [
    ["story:add", { type: "story:add", storyId: "s9", input: { title: "Nova" } }],
    ["story:update", { type: "story:update", storyId: "s2", input: { title: "X" } }],
    ["story:remove", { type: "story:remove", storyId: "s2" }],
    ["story:finalize", { type: "story:finalize", estimate: 3 }],
    ["story:skip", { type: "story:skip" }],
    ["vote:cast", { type: "vote:cast", card: 8 }],
    ["vote:retract", { type: "vote:retract" }],
    ["round:reveal", { type: "round:reveal" }],
    ["round:reset", { type: "round:reset" }],
    ["session:end", { type: "session:end" }],
  ];

  it.each(writes)("refuses %s afterwards, for everyone", (_label, command) => {
    for (const actor of [ANA, BETO]) {
      expect(applyCommand(endedRoom(), actor, command, LATER)).toEqual({
        ok: false,
        error: "SESSION_ENDED",
      });
    }
  });

  it("refuses getStoryDetails afterwards", () => {
    expect(getStoryDetails(endedRoom(), ANA, "s1")).toEqual({
      ok: false,
      error: "SESSION_ENDED",
    });
  });

  it("shows a read-only visitor the summary, with no `me`", () => {
    const view = toRoomView(endedRoom(), null);
    expect(view.session).toBe("ended");
    expect(view.me).toBeNull();
    expect(view.summary).toEqual({
      items: [{ storyId: "s1", title: "Login", finalEstimate: 5 }],
      total: 5,
    });
  });
});
