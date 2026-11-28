import { describe, expect, it } from "vitest";
import { connect, disconnect, join, type JoinParams } from "../src/presence.js";
import { MAX_PARTICIPANTS, type Room } from "../src/room.js";
import {
  ANA,
  BETO,
  NOW,
  expectAccepted,
  roomWithAna,
  roomWithAnaAndBeto,
} from "./support/rooms.js";

const LATER = NOW + 5_000;

function params(overrides: Partial<JoinParams> = {}): JoinParams {
  return {
    participantId: "participant-caio",
    token: "c".repeat(43),
    displayName: "Caio",
    now: LATER,
    ...overrides,
  };
}

function findParticipant(room: Room, id: string) {
  const participant = room.participants.find((p) => p.id === id);
  if (participant === undefined) throw new Error(`participant ${id} not found`);
  return participant;
}

/** Fills the list up to `count` people (Ana included). */
function roomWithPeople(count: number): Room {
  let room = roomWithAna();
  for (let i = 2; i <= count; i++) {
    room = expectAccepted(
      join(room, params({ participantId: `p-${String(i)}`, displayName: `Pessoa ${String(i)}` })),
    ).room;
  }
  return room;
}

describe("join (FR-003, FR-004, FR-007)", () => {
  it("adds a connected participant with the next joinSeq and announces the entry", () => {
    const room = roomWithAnaAndBeto();

    const { room: next, events } = expectAccepted(join(room, params()));

    expect(findParticipant(next, "participant-caio")).toEqual({
      id: "participant-caio",
      token: "c".repeat(43),
      displayName: "Caio",
      joinSeq: 3,
      connectionCount: 1,
      disconnectedAt: null,
    });
    expect(next.nextJoinSeq).toBe(4);
    expect(next.participants.map((p) => p.id)).toEqual([ANA, BETO, "participant-caio"]);
    expect(events).toEqual([
      { type: "participantJoined", participantId: "participant-caio", displayName: "Caio" },
    ]);
  });

  it("stores the trimmed name and keeps the facilitator", () => {
    const { room } = expectAccepted(join(roomWithAna(), params({ displayName: "  Caio  " })));
    expect(findParticipant(room, "participant-caio").displayName).toBe("Caio");
    expect(room.facilitatorId).toBe(ANA);
  });

  it("counts as activity: version + 1 and lastActivityAt = now", () => {
    const room = roomWithAna();
    const { room: next } = expectAccepted(join(room, params()));
    expect(next.version).toBe(room.version + 1);
    expect(next.lastActivityAt).toBe(LATER);
  });

  it.each(["beto", "BETO", "  Beto  "])(
    "refuses %j with NAME_TAKEN, case-insensitively (FR-004)",
    (displayName) => {
      expect(join(roomWithAnaAndBeto(), params({ displayName }))).toEqual({
        ok: false,
        error: "NAME_TAKEN",
      });
    },
  );

  it("keeps the name of someone disconnected within the grace period reserved", () => {
    const room = expectAccepted(disconnect(roomWithAnaAndBeto(), BETO, NOW)).room;
    expect(findParticipant(room, BETO).connectionCount).toBe(0);
    expect(join(room, params({ displayName: "Beto" }))).toEqual({
      ok: false,
      error: "NAME_TAKEN",
    });
  });

  it.each(["", "   ", "a".repeat(31)])("refuses %j with INVALID_NAME", (displayName) => {
    expect(join(roomWithAna(), params({ displayName }))).toEqual({
      ok: false,
      error: "INVALID_NAME",
    });
  });

  it(`accepts up to ${String(MAX_PARTICIPANTS)} people and refuses the next one with ROOM_FULL`, () => {
    expect(MAX_PARTICIPANTS).toBe(30);
    const almostFull = roomWithPeople(MAX_PARTICIPANTS - 1);
    const full = expectAccepted(join(almostFull, params())).room;
    expect(full.participants).toHaveLength(MAX_PARTICIPANTS);

    expect(
      join(full, params({ participantId: "participant-extra", displayName: "Extra" })),
    ).toEqual({ ok: false, error: "ROOM_FULL" });
  });

  it("refuses to join an ended session with SESSION_ENDED", () => {
    const ended: Room = { ...roomWithAna(), session: "ended" };
    expect(join(ended, params())).toEqual({ ok: false, error: "SESSION_ENDED" });
  });

  it("leaves the room untouched when refused", () => {
    const room = roomWithAnaAndBeto();
    join(room, params({ displayName: "Beto" }));
    expect(room).toEqual(roomWithAnaAndBeto());
  });
});

describe("connect and disconnect", () => {
  it("counts the sockets of one identity (several tabs)", () => {
    let room = expectAccepted(connect(roomWithAnaAndBeto(), BETO, LATER)).room;
    expect(findParticipant(room, BETO).connectionCount).toBe(2);

    room = expectAccepted(disconnect(room, BETO, LATER)).room;
    expect(findParticipant(room, BETO)).toMatchObject({
      connectionCount: 1,
      disconnectedAt: null,
    });
  });

  it("marks the participant as disconnected when the last socket closes", () => {
    const room = roomWithAnaAndBeto();

    const { room: next, events } = expectAccepted(disconnect(room, BETO, LATER));

    expect(findParticipant(next, BETO)).toMatchObject({
      connectionCount: 0,
      disconnectedAt: LATER,
    });
    expect(next.version).toBe(room.version + 1);
    expect(events).toEqual([{ type: "participantDisconnected", participantId: BETO }]);
  });

  it("clears disconnectedAt and announces the return on reconnection", () => {
    const disconnected = expectAccepted(disconnect(roomWithAnaAndBeto(), BETO, NOW)).room;

    const { room, events } = expectAccepted(connect(disconnected, BETO, LATER));

    expect(findParticipant(room, BETO)).toMatchObject({
      connectionCount: 1,
      disconnectedAt: null,
    });
    expect(room.lastActivityAt).toBe(LATER);
    expect(room.version).toBe(disconnected.version + 1);
    expect(events).toEqual([{ type: "participantReconnected", participantId: BETO }]);
  });

  it("does not count a disconnection as activity", () => {
    const room = roomWithAnaAndBeto();
    const { room: next } = expectAccepted(disconnect(room, BETO, LATER));
    expect(next.lastActivityAt).toBe(room.lastActivityAt);
  });

  it("ignores participants who are not in the list", () => {
    const room = roomWithAnaAndBeto();
    expect(expectAccepted(connect(room, "nobody", LATER))).toEqual({ ok: true, room, events: [] });
    expect(expectAccepted(disconnect(room, "nobody", LATER))).toEqual({
      ok: true,
      room,
      events: [],
    });
  });
});
