import { describe, expect, it } from "vitest";
import { applyCommand, type Command } from "../src/commands.js";
import type { StoryInput } from "../src/protocol.js";
import { MAX_STORIES, type Room } from "../src/room.js";
import { getStoryDetails } from "../src/stories.js";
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

// ───────────────────────── User Story 3 ─────────────────────────

/** Ana (facilitator) and Beto with three stories: s1 current, s2 and s3 pending. */
function roomWithQueue(): Room {
  let room = roomWithAnaAndBeto();
  room = apply(room, ANA, addStory("s1", "Login"));
  room = apply(
    room,
    ANA,
    addStory("s2", "Cadastro", { description: "Formulário", link: "https://exemplo.com/2" }),
  );
  return apply(room, ANA, addStory("s3", "Perfil"));
}

/** The queue with the current story's round revealed: Ana 5, Beto 8. */
function revealedQueue(): Room {
  let room = roomWithQueue();
  room = apply(room, ANA, { type: "vote:cast", card: 5 });
  room = apply(room, BETO, { type: "vote:cast", card: 8 });
  return apply(room, ANA, { type: "round:reveal" });
}

const statuses = (room: Room) => room.stories.map((s) => [s.id, s.status, s.finalEstimate]);

describe("story:finalize (FR-023, FR-025)", () => {
  it("is refused to anyone but the facilitator", () => {
    expect(
      applyCommand(revealedQueue(), BETO, { type: "story:finalize", estimate: 5 }, LATER),
    ).toEqual({ ok: false, error: "NOT_FACILITATOR" });
  });

  it("is refused while the round is still voting", () => {
    expect(
      applyCommand(roomWithQueue(), ANA, { type: "story:finalize", estimate: 5 }, LATER),
    ).toEqual({ ok: false, error: "ROUND_NOT_REVEALED" });
  });

  it("is refused without a current story", () => {
    expect(
      applyCommand(roomWithAnaAndBeto(), ANA, { type: "story:finalize", estimate: 5 }, LATER),
    ).toEqual({ ok: false, error: "NO_CURRENT_STORY" });
  });

  it.each(["?", "☕", 4, "5", null])(
    "refuses the estimate %j with INVALID_ESTIMATE",
    (estimate) => {
      const command = { type: "story:finalize", estimate } as unknown as Command;
      expect(applyCommand(revealedQueue(), ANA, command, LATER)).toEqual({
        ok: false,
        error: "INVALID_ESTIMATE",
      });
    },
  );

  it("records the estimate and starts the next pending story with a fresh round", () => {
    const { room, events } = expectAccepted(
      applyCommand(revealedQueue(), ANA, { type: "story:finalize", estimate: 5 }, LATER),
    );

    expect(statuses(room)).toEqual([
      ["s1", "estimated", 5],
      ["s2", "current", null],
      ["s3", "pending", null],
    ]);
    expect(room.currentStoryId).toBe("s2");
    expect(room.round).toEqual({
      storyId: "s2",
      number: 1,
      status: "voting",
      votes: new Map(),
      revealed: null,
    });
    expect(events).toEqual([
      { type: "storyFinalized", storyId: "s1", estimate: 5 },
      { type: "storyStarted", storyId: "s2" },
    ]);
  });

  it("accepts any numeric card, not only the suggestion", () => {
    const { room } = expectAccepted(
      applyCommand(revealedQueue(), ANA, { type: "story:finalize", estimate: 21 }, LATER),
    );
    expect(room.stories[0]?.finalEstimate).toBe(21);
  });

  it("clears the current story and the round when no pending story is left", () => {
    let room = apply(roomWithAnaAndBeto(), ANA, addStory("s1", "Login"));
    room = apply(room, ANA, { type: "vote:cast", card: 3 });
    room = apply(room, ANA, { type: "round:reveal" });

    const { room: next, events } = expectAccepted(
      applyCommand(room, ANA, { type: "story:finalize", estimate: 3 }, LATER),
    );

    expect(statuses(next)).toEqual([["s1", "estimated", 3]]);
    expect(next.currentStoryId).toBeNull();
    expect(next.round).toBeNull();
    expect(events).toEqual([{ type: "storyFinalized", storyId: "s1", estimate: 3 }]);
  });

  it("counts as activity: version + 1 and lastActivityAt = now", () => {
    const room = revealedQueue();
    const { room: next } = expectAccepted(
      applyCommand(room, ANA, { type: "story:finalize", estimate: 5 }, LATER),
    );
    expect(next.version).toBe(room.version + 1);
    expect(next.lastActivityAt).toBe(LATER);
  });
});

describe("story:skip (FR-024, FR-025)", () => {
  it("is refused to anyone but the facilitator", () => {
    expect(applyCommand(roomWithQueue(), BETO, { type: "story:skip" }, LATER)).toEqual({
      ok: false,
      error: "NOT_FACILITATOR",
    });
  });

  it("is refused without a current story", () => {
    expect(applyCommand(roomWithAnaAndBeto(), ANA, { type: "story:skip" }, LATER)).toEqual({
      ok: false,
      error: "NO_CURRENT_STORY",
    });
  });

  it.each([
    ["voting", roomWithQueue],
    ["revealed", revealedQueue],
  ] as const)("skips a %s story without an estimate and advances", (_label, build) => {
    const { room, events } = expectAccepted(
      applyCommand(build(), ANA, { type: "story:skip" }, LATER),
    );

    expect(statuses(room)).toEqual([
      ["s1", "skipped", null],
      ["s2", "current", null],
      ["s3", "pending", null],
    ]);
    expect(room.round).toMatchObject({ storyId: "s2", number: 1, status: "voting" });
    expect(events).toEqual([
      { type: "storySkipped", storyId: "s1" },
      { type: "storyStarted", storyId: "s2" },
    ]);
  });

  it("advances in registration order until no pending story is left", () => {
    let room = apply(roomWithQueue(), ANA, { type: "story:skip" });
    room = apply(room, ANA, { type: "story:skip" });
    expect(room.currentStoryId).toBe("s3");

    const { room: last, events } = expectAccepted(
      applyCommand(room, ANA, { type: "story:skip" }, LATER),
    );
    expect(last.currentStoryId).toBeNull();
    expect(last.round).toBeNull();
    expect(events).toEqual([{ type: "storySkipped", storyId: "s3" }]);
  });

  it("makes a story added after the queue ran out current at once", () => {
    let room = apply(roomWithAnaAndBeto(), ANA, addStory("s1", "Login"));
    room = apply(room, ANA, { type: "story:skip" });
    const next = apply(room, ANA, addStory("s2", "Cadastro"));
    expect(next.currentStoryId).toBe("s2");
    expect(next.round).toMatchObject({ storyId: "s2", number: 1, status: "voting" });
  });

  it("counts as activity: version + 1 and lastActivityAt = now", () => {
    const room = roomWithQueue();
    const { room: next } = expectAccepted(applyCommand(room, ANA, { type: "story:skip" }, LATER));
    expect(next.version).toBe(room.version + 1);
    expect(next.lastActivityAt).toBe(LATER);
  });
});

function updateStory(storyId: string, input: StoryInput): Command {
  return { type: "story:update", storyId, input };
}

describe("story:update (FR-009)", () => {
  it("is refused to anyone but the facilitator", () => {
    expect(applyCommand(roomWithQueue(), BETO, updateStory("s2", { title: "X" }), LATER)).toEqual({
      ok: false,
      error: "NOT_FACILITATOR",
    });
  });

  it("is refused for an unknown story", () => {
    expect(applyCommand(roomWithQueue(), ANA, updateStory("nope", { title: "X" }), LATER)).toEqual({
      ok: false,
      error: "STORY_NOT_FOUND",
    });
  });

  it.each([
    ["estimated", (room: Room) => apply(room, ANA, { type: "story:finalize", estimate: 5 })],
    ["skipped", (room: Room) => apply(room, ANA, { type: "story:skip" })],
  ] as const)("is refused for an %s story", (_label, settle) => {
    const room = settle(revealedQueue());
    expect(applyCommand(room, ANA, updateStory("s1", { title: "X" }), LATER)).toEqual({
      ok: false,
      error: "STORY_NOT_EDITABLE",
    });
  });

  it.each([
    ["an empty title", { title: "  " }, "INVALID_STORY"],
    [
      "a 2,001-character description",
      { title: "X", description: "d".repeat(2001) },
      "INVALID_STORY",
    ],
    ["an ftp: link", { title: "X", link: "ftp://exemplo.com" }, "INVALID_LINK"],
  ] as const)("refuses %s with the same rules as story:add", (_label, input, error) => {
    expect(applyCommand(roomWithQueue(), ANA, updateStory("s2", input), LATER)).toEqual({
      ok: false,
      error,
    });
  });

  it("changes title, description and link of a pending story, keeping its status", () => {
    const { room, events } = expectAccepted(
      applyCommand(
        roomWithQueue(),
        ANA,
        updateStory("s2", { title: " Cadastro com Google ", description: "", link: null }),
        LATER,
      ),
    );
    expect(room.stories[1]).toEqual({
      id: "s2",
      title: "Cadastro com Google",
      description: null,
      link: null,
      status: "pending",
      finalEstimate: null,
    });
    expect(events).toEqual([]);
  });

  it("changes the current story without touching its round or votes", () => {
    const room = revealedQueue();
    const { room: next } = expectAccepted(
      applyCommand(room, ANA, updateStory("s1", { title: "Login com e-mail" }), LATER),
    );
    expect(next.stories[0]).toMatchObject({ title: "Login com e-mail", status: "current" });
    expect(next.round).toBe(room.round);
  });

  it("counts as activity: version + 1 and lastActivityAt = now", () => {
    const room = roomWithQueue();
    const { room: next } = expectAccepted(
      applyCommand(room, ANA, updateStory("s2", { title: "X" }), LATER),
    );
    expect(next.version).toBe(room.version + 1);
    expect(next.lastActivityAt).toBe(LATER);
  });
});

describe("story:remove (FR-009)", () => {
  const remove = (storyId: string): Command => ({ type: "story:remove", storyId });

  it("is refused to anyone but the facilitator", () => {
    expect(applyCommand(roomWithQueue(), BETO, remove("s2"), LATER)).toEqual({
      ok: false,
      error: "NOT_FACILITATOR",
    });
  });

  it("is refused for an unknown story", () => {
    expect(applyCommand(roomWithQueue(), ANA, remove("nope"), LATER)).toEqual({
      ok: false,
      error: "STORY_NOT_FOUND",
    });
  });

  it("is refused for the current story, which can only be skipped", () => {
    expect(applyCommand(roomWithQueue(), ANA, remove("s1"), LATER)).toEqual({
      ok: false,
      error: "STORY_NOT_EDITABLE",
    });
  });

  it.each([
    ["estimated", (room: Room) => apply(room, ANA, { type: "story:finalize", estimate: 5 })],
    ["skipped", (room: Room) => apply(room, ANA, { type: "story:skip" })],
  ] as const)("is refused for an %s story", (_label, settle) => {
    expect(applyCommand(settle(revealedQueue()), ANA, remove("s1"), LATER)).toEqual({
      ok: false,
      error: "STORY_NOT_EDITABLE",
    });
  });

  it("removes a pending story from the list", () => {
    const { room, events } = expectAccepted(
      applyCommand(roomWithQueue(), ANA, remove("s2"), LATER),
    );
    expect(room.stories.map((s) => s.id)).toEqual(["s1", "s3"]);
    expect(room.currentStoryId).toBe("s1");
    expect(events).toEqual([]);
  });

  it("counts as activity: version + 1 and lastActivityAt = now", () => {
    const room = roomWithQueue();
    const { room: next } = expectAccepted(applyCommand(room, ANA, remove("s2"), LATER));
    expect(next.version).toBe(room.version + 1);
    expect(next.lastActivityAt).toBe(LATER);
  });
});

describe("getStoryDetails (story:get)", () => {
  it("is refused to anyone but the facilitator", () => {
    expect(getStoryDetails(roomWithQueue(), BETO, "s2")).toEqual({
      ok: false,
      error: "NOT_FACILITATOR",
    });
  });

  it("is refused for an unknown story", () => {
    expect(getStoryDetails(roomWithQueue(), ANA, "nope")).toEqual({
      ok: false,
      error: "STORY_NOT_FOUND",
    });
  });

  it("is refused once the session has ended", () => {
    const ended: Room = { ...roomWithQueue(), session: "ended" };
    expect(getStoryDetails(ended, ANA, "s2")).toEqual({ ok: false, error: "SESSION_ENDED" });
  });

  it("returns the full details of a story without changing the room", () => {
    const room = roomWithQueue();
    const { version, lastActivityAt, stories } = room;

    expect(getStoryDetails(room, ANA, "s2")).toEqual({
      ok: true,
      story: {
        id: "s2",
        title: "Cadastro",
        description: "Formulário",
        link: "https://exemplo.com/2",
      },
    });
    expect(room.version).toBe(version);
    expect(room.lastActivityAt).toBe(lastActivityAt);
    expect(room.stories).toBe(stories);
  });
});
