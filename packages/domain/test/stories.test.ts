import { describe, expect, it } from "vitest";
import { applyCommand, type Command } from "../src/commands.js";
import type { StoryInput } from "../src/protocol.js";
import { MAX_STORIES, type Room } from "../src/room.js";
import { ANA, BETO, NOW, apply, expectAccepted, roomWithAnaAndBeto } from "./support/rooms.js";

const LATER = NOW + 10_000;

function addStory(storyId: string, title: string, extra: Omit<StoryInput, "title"> = {}): Command {
  return { type: "story:add", storyId, input: { title, ...extra } };
}

describe("story:add (FR-008, FR-010)", () => {
  it("is refused to anyone but the facilitator", () => {
    expect(applyCommand(roomWithAnaAndBeto(), BETO, addStory("s1", "Login"), LATER)).toEqual({
      ok: false,
      error: "NOT_FACILITATOR",
    });
  });

  it.each([
    ["an empty title", { title: "" }, "INVALID_STORY"],
    ["a 201-character title", { title: "t".repeat(201) }, "INVALID_STORY"],
    ["a javascript: link", { title: "Login", link: "javascript:alert(1)" }, "INVALID_LINK"],
  ] as const)("refuses %s", (_label, input, error) => {
    expect(
      applyCommand(roomWithAnaAndBeto(), ANA, { type: "story:add", storyId: "s1", input }, LATER),
    ).toEqual({ ok: false, error });
  });

  it(`refuses the ${String(MAX_STORIES + 1)}st story with STORY_LIMIT`, () => {
    expect(MAX_STORIES).toBe(50);
    let room = roomWithAnaAndBeto();
    for (let i = 1; i <= MAX_STORIES; i++) {
      room = apply(room, ANA, addStory(`s${String(i)}`, `História ${String(i)}`));
    }
    expect(room.stories).toHaveLength(MAX_STORIES);
    expect(applyCommand(room, ANA, addStory("extra", "Extra"), LATER)).toEqual({
      ok: false,
      error: "STORY_LIMIT",
    });
  });

  it("makes the first story current, with a fresh voting round, and announces it", () => {
    const room = roomWithAnaAndBeto();

    const { room: next, events } = expectAccepted(
      applyCommand(
        room,
        ANA,
        addStory("s1", "  Login com e-mail  ", {
          description: "Entrar com e-mail e senha",
          link: "https://exemplo.com/historia/1",
        }),
        LATER,
      ),
    );

    expect(next.stories).toEqual([
      {
        id: "s1",
        title: "Login com e-mail",
        description: "Entrar com e-mail e senha",
        link: "https://exemplo.com/historia/1",
        status: "current",
        finalEstimate: null,
      },
    ]);
    expect(next.currentStoryId).toBe("s1");
    expect(next.round).toEqual({
      storyId: "s1",
      number: 1,
      status: "voting",
      votes: new Map(),
      revealed: null,
    });
    expect(events).toEqual([{ type: "storyStarted", storyId: "s1" }]);
  });

  it("queues the next stories as pending, keeping the current one and its round", () => {
    const withCurrent = apply(roomWithAnaAndBeto(), ANA, addStory("s1", "Login"));

    const { room, events } = expectAccepted(
      applyCommand(withCurrent, ANA, addStory("s2", "Cadastro"), LATER),
    );

    expect(room.stories.map((s) => [s.id, s.status])).toEqual([
      ["s1", "current"],
      ["s2", "pending"],
    ]);
    expect(room.currentStoryId).toBe("s1");
    expect(room.round).toBe(withCurrent.round);
    expect(events).toEqual([]);
  });

  it("counts as activity: version + 1 and lastActivityAt = now", () => {
    const room: Room = roomWithAnaAndBeto();
    const { room: next } = expectAccepted(applyCommand(room, ANA, addStory("s1", "Login"), LATER));
    expect(next.version).toBe(room.version + 1);
    expect(next.lastActivityAt).toBe(LATER);
  });
});
