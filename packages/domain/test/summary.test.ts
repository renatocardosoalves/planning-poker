import { describe, expect, it } from "vitest";
import type { Room } from "../src/room.js";
import { buildSummary, formatSummaryText } from "../src/summary.js";
import { toRoomView } from "../src/view.js";
import { ANA, BETO, apply, roomWithAnaAndBeto } from "./support/rooms.js";

function addStory(room: Room, storyId: string, title: string): Room {
  return apply(room, ANA, { type: "story:add", storyId, input: { title } });
}

/** Votes 5 for both, reveals and records `estimate` for the current story. */
function estimate(room: Room, value: 0 | 3 | 5 | 8): Room {
  let next = apply(room, ANA, { type: "vote:cast", card: 5 });
  next = apply(next, BETO, { type: "vote:cast", card: 5 });
  next = apply(next, ANA, { type: "round:reveal" });
  return apply(next, ANA, { type: "story:finalize", estimate: value });
}

/** Login (5), Cadastro (skipped), Perfil (5), Busca (current) and Ajuda (pending). */
function settledRoom(): Room {
  let room = roomWithAnaAndBeto();
  for (const [id, title] of [
    ["s1", "Login"],
    ["s2", "Cadastro"],
    ["s3", "Perfil"],
    ["s4", "Busca"],
    ["s5", "Ajuda"],
  ] as const) {
    room = addStory(room, id, title);
  }
  room = estimate(room, 5);
  room = apply(room, ANA, { type: "story:skip" });
  return estimate(room, 5);
}

describe("buildSummary (FR-026, FR-027)", () => {
  it("lists only estimated and skipped stories, in registration order, with the total", () => {
    expect(buildSummary(settledRoom())).toEqual({
      items: [
        { storyId: "s1", title: "Login", finalEstimate: 5 },
        { storyId: "s2", title: "Cadastro", finalEstimate: null },
        { storyId: "s3", title: "Perfil", finalEstimate: 5 },
      ],
      total: 10,
    });
  });

  it("is empty, with total 0, before any story is settled", () => {
    expect(buildSummary(addStory(roomWithAnaAndBeto(), "s1", "Login"))).toEqual({
      items: [],
      total: 0,
    });
  });

  it("counts an estimate of 0 as a number, not as missing", () => {
    const room = estimate(addStory(roomWithAnaAndBeto(), "s1", "Login"), 0);
    expect(buildSummary(room)).toEqual({
      items: [{ storyId: "s1", title: "Login", finalEstimate: 0 }],
      total: 0,
    });
  });
});

describe("formatSummaryText (FR-029)", () => {
  it("writes one line per story and the total, as plain text", () => {
    expect(formatSummaryText(buildSummary(settledRoom()))).toBe(
      ["Login: 5", "Cadastro: sem estimativa", "Perfil: 5", "Total: 10"].join("\n"),
    );
  });

  it("writes only the total when nothing was settled", () => {
    expect(formatSummaryText({ items: [], total: 0 })).toBe("Total: 0");
  });
});

describe("toRoomView summary", () => {
  it("carries the real summary for every viewer", () => {
    const room = settledRoom();
    const summary = buildSummary(room);
    expect(toRoomView(room, ANA).summary).toEqual(summary);
    expect(toRoomView(room, BETO).summary).toEqual(summary);
    expect(toRoomView(room, null).summary).toEqual(summary);
  });
});
