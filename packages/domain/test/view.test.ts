import { describe, expect, it } from "vitest";
import type { Card } from "../src/protocol.js";
import { join } from "../src/presence.js";
import type { Room } from "../src/room.js";
import { toRoomView } from "../src/view.js";
import { ANA, BETO, NOW, apply, expectAccepted, roomWithAnaAndBeto } from "./support/rooms.js";

const CAIO = "participant-caio";
const PEOPLE = [ANA, BETO, CAIO] as const;

const ROOM_VIEW_KEYS = [
  "currentStory",
  "facilitatorId",
  "me",
  "participants",
  "roomId",
  "round",
  "session",
  "stories",
  "summary",
  "version",
];
const PARTICIPANT_VIEW_KEYS = ["connected", "displayName", "hasVoted", "id", "isFacilitator"];
const STORY_VIEW_KEYS = ["finalEstimate", "id", "status", "title"];

/** Ana (facilitator), Beto and Caio, one current story and one pending, no votes yet. */
function votingRoom(): Room {
  let room = expectAccepted(
    join(roomWithAnaAndBeto(), {
      participantId: CAIO,
      token: "c".repeat(43),
      displayName: "Caio",
      now: NOW,
    }),
  ).room;
  room = apply(room, ANA, {
    type: "story:add",
    storyId: "s1",
    input: {
      title: "Login com e-mail",
      description: "Entrar com e-mail e senha",
      link: "https://exemplo.com/historia/1",
    },
  });
  return apply(room, ANA, {
    type: "story:add",
    storyId: "s2",
    input: { title: "Cadastro", description: "Descrição secreta da pendente" },
  });
}

function withVotes(votes: Partial<Record<(typeof PEOPLE)[number], Card>>): Room {
  let room = votingRoom();
  for (const [person, card] of Object.entries(votes)) {
    room = apply(room, person, { type: "vote:cast", card });
  }
  return room;
}

const scenarios: readonly (readonly [string, Partial<Record<(typeof PEOPLE)[number], Card>>])[] = [
  ["nobody has voted", {}],
  ["Ana and Beto voted, Caio did not", { [ANA]: 3, [BETO]: 5 }],
  ["only Caio voted", { [CAIO]: "?" }],
  ["everyone voted", { [ANA]: 8, [BETO]: 8, [CAIO]: "☕" }],
];

describe("toRoomView while voting: vote secrecy (FR-013, SC-004)", () => {
  describe.each(scenarios)("when %s", (_label, votes) => {
    const room = withVotes(votes);

    it.each(PEOPLE)("shows %s only who voted, plus their own vote in me.vote", (viewer) => {
      const view = toRoomView(room, viewer);

      // Field by field: the only vote value in the whole view is the viewer's own.
      expect(view.round).toEqual({
        status: "voting",
        number: 1,
        votedCount: Object.keys(votes).length,
      });
      for (const participant of view.participants) {
        expect(Object.keys(participant).sort()).toEqual(PARTICIPANT_VIEW_KEYS);
        expect(participant.hasVoted).toBe(participant.id in votes);
      }
      expect(view.me).toEqual({
        participantId: viewer,
        isFacilitator: viewer === ANA,
        vote: votes[viewer] ?? null,
      });
    });
  });
});

describe("toRoomView: shape and filtering", () => {
  const room = withVotes({ [ANA]: 3, [BETO]: 5 });

  it("exposes only the fields of the contract, never secrets or internals", () => {
    const view = toRoomView(room, BETO);
    expect(Object.keys(view).sort()).toEqual(ROOM_VIEW_KEYS);

    const json = JSON.stringify(view);
    for (const participant of room.participants) {
      expect(json).not.toContain(participant.token);
    }
    expect(json).not.toMatch(/token|formerMembers|connectionCount|lastActivityAt|joinSeq/);
  });

  it("describes the room for the viewer", () => {
    const view = toRoomView(room, BETO);
    expect(view).toMatchObject({
      roomId: room.id,
      version: room.version,
      session: "active",
      facilitatorId: ANA,
      summary: { items: [], total: 0 },
    });
  });

  it("lists participants in join order, with role and connection", () => {
    const view = toRoomView(room, CAIO);
    expect(view.participants).toEqual([
      { id: ANA, displayName: "Ana", isFacilitator: true, connected: true, hasVoted: true },
      { id: BETO, displayName: "Beto", isFacilitator: false, connected: true, hasVoted: true },
      { id: CAIO, displayName: "Caio", isFacilitator: false, connected: true, hasVoted: false },
    ]);
  });

  it("orders participants by joinSeq even when the list is stored out of order", () => {
    const shuffled: Room = { ...room, participants: [...room.participants].reverse() };
    expect(toRoomView(shuffled, ANA).participants.map((p) => p.id)).toEqual(PEOPLE);
  });

  it("marks disconnected people as not connected", () => {
    const disconnected: Room = {
      ...room,
      participants: room.participants.map((p) =>
        p.id === BETO ? { ...p, connectionCount: 0, disconnectedAt: NOW } : p,
      ),
    };
    const beto = toRoomView(disconnected, ANA).participants.find((p) => p.id === BETO);
    expect(beto?.connected).toBe(false);
  });

  it("sends the light story list, with description and link only in currentStory", () => {
    const view = toRoomView(room, BETO);
    for (const story of view.stories) {
      expect(Object.keys(story).sort()).toEqual(STORY_VIEW_KEYS);
    }
    expect(view.stories).toEqual([
      { id: "s1", title: "Login com e-mail", status: "current", finalEstimate: null },
      { id: "s2", title: "Cadastro", status: "pending", finalEstimate: null },
    ]);
    expect(view.currentStory).toEqual({
      id: "s1",
      title: "Login com e-mail",
      description: "Entrar com e-mail e senha",
      link: "https://exemplo.com/historia/1",
    });
    expect(JSON.stringify(view)).not.toContain("Descrição secreta da pendente");
  });

  it("has no current story nor round before the first story", () => {
    const view = toRoomView(roomWithAnaAndBeto(), ANA);
    expect(view.currentStory).toBeNull();
    expect(view.round).toBeNull();
    expect(view.stories).toEqual([]);
    expect(view.me?.vote).toBeNull();
  });

  it("gives read-only visitors (viewer null) no `me`", () => {
    const view = toRoomView(room, null);
    expect(view.me).toBeNull();
    expect(
      view.participants.every((p) => Object.keys(p).sort().join() === PARTICIPANT_VIEW_KEYS.join()),
    ).toBe(true);
  });
});

describe("toRoomView after the reveal (FR-017, FR-021)", () => {
  const revealed = apply(withVotes({ [ANA]: 3, [BETO]: 5, [CAIO]: "?" }), ANA, {
    type: "round:reveal",
  });

  it("shows every vote and the server-side result", () => {
    expect(toRoomView(revealed, BETO).round).toEqual({
      status: "revealed",
      number: 1,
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
    });
  });

  it("gives every viewer, read-only visitors included, the same round", () => {
    const rounds = [...PEOPLE, null].map((viewer) => toRoomView(revealed, viewer).round);
    for (const round of rounds) expect(round).toEqual(rounds[0]);
  });

  it("drops hasVoted and me.vote, which only make sense while voting", () => {
    const view = toRoomView(revealed, ANA);
    expect(view.participants.every((p) => !p.hasVoted)).toBe(true);
    expect(view.me?.vote).toBeNull();
  });
});
