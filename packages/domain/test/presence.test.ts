import { describe, expect, it } from "vitest";
import { connect, disconnect, join, type JoinParams } from "../src/presence.js";
import { MAX_PARTICIPANTS, type Room } from "../src/room.js";
import {
  ANA,
  BETO,
  NOW,
  apply,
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

// ───────────────────────── User Story 5: reconnection and re-entry ─────────────────────────

const ANA_TOKEN = "a".repeat(43);
const BETO_TOKEN = "b".repeat(43);

/** Ana and Beto with a current story; Beto voted 5 and his last socket closed. */
function roomWithBetoVotedAndGone(): Room {
  let room = roomWithAnaAndBeto();
  room = apply(room, ANA, { type: "story:add", storyId: "s1", input: { title: "Login" } });
  room = apply(room, BETO, { type: "vote:cast", card: 5 });
  return expectAccepted(disconnect(room, BETO, NOW)).room;
}

/** Beto left the list after the grace period: only his token and last name are kept (FR-031). */
function roomWithFormerBeto(): Room {
  const room = roomWithAnaAndBeto();
  return {
    ...room,
    participants: room.participants.filter((p) => p.id !== BETO),
    formerMembers: new Map([[BETO_TOKEN, { lastDisplayName: "Beto" }]]),
  };
}

/** Fills the list up to MAX_PARTICIPANTS, then disconnects Beto (who stays in the list). */
function fullRoomWithBetoDisconnected(): Room {
  let room = roomWithAnaAndBeto();
  for (let i = 3; i <= MAX_PARTICIPANTS; i++) {
    room = expectAccepted(
      join(room, params({ participantId: `p-${String(i)}`, displayName: `Pessoa ${String(i)}` })),
    ).room;
  }
  return expectAccepted(disconnect(room, BETO, NOW)).room;
}

describe("join with the token of someone in the list (FR-030)", () => {
  it("restores name, role and vote and announces the return", () => {
    const room = roomWithBetoVotedAndGone();

    const result = expectAccepted(
      join(room, params({ presentedToken: BETO_TOKEN, displayName: undefined })),
    );

    expect(result).toMatchObject({ participantId: BETO, token: BETO_TOKEN });
    expect(findParticipant(result.room, BETO)).toMatchObject({
      displayName: "Beto",
      joinSeq: 2,
      connectionCount: 1,
      disconnectedAt: null,
    });
    expect(result.room.participants).toHaveLength(2);
    expect(result.room.round?.votes.get(BETO)).toBe(5);
    expect(result.room.lastActivityAt).toBe(LATER);
    expect(result.room.version).toBe(room.version + 1);
    expect(result.events).toEqual([{ type: "participantReconnected", participantId: BETO }]);
  });

  it("keeps the facilitator role of the facilitator who comes back", () => {
    const gone = expectAccepted(disconnect(roomWithAnaAndBeto(), ANA, NOW)).room;
    const { room } = expectAccepted(join(gone, params({ presentedToken: ANA_TOKEN })));
    expect(room.facilitatorId).toBe(ANA);
  });

  it("ignores the name sent along with a known token", () => {
    const room = roomWithBetoVotedAndGone();
    const { room: next } = expectAccepted(
      join(room, params({ presentedToken: BETO_TOKEN, displayName: "Outro nome" })),
    );
    expect(findParticipant(next, BETO).displayName).toBe("Beto");
  });

  it("keeps a person with two tabs connected until the last one closes", () => {
    const room = roomWithAnaAndBeto();

    const second = expectAccepted(join(room, params({ presentedToken: BETO_TOKEN })));
    expect(findParticipant(second.room, BETO).connectionCount).toBe(2);
    expect(second.events).toEqual([]);
    expect(second.room.version).toBe(room.version);

    const oneClosed = expectAccepted(disconnect(second.room, BETO, LATER));
    expect(findParticipant(oneClosed.room, BETO)).toMatchObject({
      connectionCount: 1,
      disconnectedAt: null,
    });
    expect(oneClosed.events).toEqual([]);

    const bothClosed = expectAccepted(disconnect(oneClosed.room, BETO, LATER));
    expect(findParticipant(bothClosed.room, BETO).connectionCount).toBe(0);
    expect(bothClosed.events).toEqual([{ type: "participantDisconnected", participantId: BETO }]);
  });

  it("accepts the return of someone in the list even with the room full", () => {
    const room = fullRoomWithBetoDisconnected();
    expect(room.participants).toHaveLength(MAX_PARTICIPANTS);

    const { room: next } = expectAccepted(join(room, params({ presentedToken: BETO_TOKEN })));
    expect(findParticipant(next, BETO).connectionCount).toBe(1);
  });
});

describe("join with the token of a former member (FR-031)", () => {
  it("re-enters with the last name, a new joinSeq, no vote and no role", () => {
    let room = roomWithFormerBeto();
    room = apply(room, ANA, { type: "story:add", storyId: "s1", input: { title: "Login" } });

    const result = expectAccepted(
      join(
        room,
        params({
          participantId: "participant-beto-2",
          presentedToken: BETO_TOKEN,
          displayName: undefined,
        }),
      ),
    );

    expect(result).toMatchObject({ participantId: "participant-beto-2", token: BETO_TOKEN });
    expect(findParticipant(result.room, "participant-beto-2")).toEqual({
      id: "participant-beto-2",
      token: BETO_TOKEN,
      displayName: "Beto",
      joinSeq: 3,
      connectionCount: 1,
      disconnectedAt: null,
    });
    expect(result.room.nextJoinSeq).toBe(4);
    expect(result.room.facilitatorId).toBe(ANA);
    expect(result.room.round?.votes.size).toBe(0);
    expect(result.room.formerMembers.has(BETO_TOKEN)).toBe(false);
    expect(result.events).toEqual([
      { type: "participantJoined", participantId: "participant-beto-2", displayName: "Beto" },
    ]);
  });

  it("refuses with NAME_TAKEN when the last name is in use and no name is sent", () => {
    const taken = expectAccepted(join(roomWithFormerBeto(), params({ displayName: "beto" }))).room;

    expect(
      join(
        taken,
        params({
          participantId: "participant-beto-2",
          presentedToken: BETO_TOKEN,
          displayName: undefined,
        }),
      ),
    ).toEqual({ ok: false, error: "NAME_TAKEN" });
  });

  it("re-enters with another free name, keeping the same token", () => {
    const taken = expectAccepted(join(roomWithFormerBeto(), params({ displayName: "Beto" }))).room;

    const result = expectAccepted(
      join(
        taken,
        params({
          participantId: "participant-beto-2",
          token: "z".repeat(43),
          presentedToken: BETO_TOKEN,
          displayName: "Bia",
        }),
      ),
    );

    expect(result.token).toBe(BETO_TOKEN);
    expect(findParticipant(result.room, "participant-beto-2")).toMatchObject({
      token: BETO_TOKEN,
      displayName: "Bia",
    });
  });

  it("refuses with NAME_TAKEN a new name that is also in use", () => {
    const taken = expectAccepted(join(roomWithFormerBeto(), params({ displayName: "Beto" }))).room;
    expect(
      join(
        taken,
        params({
          participantId: "participant-beto-2",
          presentedToken: BETO_TOKEN,
          displayName: "ANA",
        }),
      ),
    ).toEqual({ ok: false, error: "NAME_TAKEN" });
  });

  it("refuses with ROOM_FULL when the list has no room left", () => {
    let room = roomWithFormerBeto();
    for (let i = 2; i <= MAX_PARTICIPANTS; i++) {
      room = expectAccepted(
        join(room, params({ participantId: `p-${String(i)}`, displayName: `Pessoa ${String(i)}` })),
      ).room;
    }
    expect(room.participants).toHaveLength(MAX_PARTICIPANTS);
    expect(
      join(
        room,
        params({
          participantId: "participant-beto-2",
          presentedToken: BETO_TOKEN,
          displayName: undefined,
        }),
      ),
    ).toEqual({ ok: false, error: "ROOM_FULL" });
  });
});

describe("join without a known token", () => {
  it("requires a name: NAME_REQUIRED", () => {
    expect(join(roomWithAna(), params({ displayName: undefined }))).toEqual({
      ok: false,
      error: "NAME_REQUIRED",
    });
    expect(
      join(roomWithAna(), params({ presentedToken: "x".repeat(43), displayName: undefined })),
    ).toEqual({ ok: false, error: "NAME_REQUIRED" });
  });

  it("treats an unknown token as a new person, with the token generated by the server", () => {
    const result = expectAccepted(
      join(roomWithAna(), params({ presentedToken: "x".repeat(43), displayName: "Caio" })),
    );
    expect(result).toMatchObject({ participantId: "participant-caio", token: "c".repeat(43) });
    expect(findParticipant(result.room, "participant-caio").token).toBe("c".repeat(43));
  });
});

describe("vacant facilitator role (FR-032a)", () => {
  /** Ana and Beto both disconnected, nobody holding the role. */
  function vacantRoom(): Room {
    let room = roomWithAnaAndBeto();
    room = expectAccepted(disconnect(room, ANA, NOW)).room;
    room = expectAccepted(disconnect(room, BETO, NOW)).room;
    return { ...room, facilitatorId: null };
  }

  it("goes to the next person who joins", () => {
    const { room, events } = expectAccepted(join(vacantRoom(), params()));
    expect(room.facilitatorId).toBe("participant-caio");
    expect(events).toEqual([
      { type: "participantJoined", participantId: "participant-caio", displayName: "Caio" },
      { type: "facilitatorChanged", participantId: "participant-caio", displayName: "Caio" },
    ]);
  });

  it("goes to the next person who reconnects, the original facilitator included", () => {
    const { room, events } = expectAccepted(
      join(vacantRoom(), params({ presentedToken: ANA_TOKEN })),
    );
    expect(room.facilitatorId).toBe(ANA);
    expect(events).toEqual([
      { type: "participantReconnected", participantId: ANA },
      { type: "facilitatorChanged", participantId: ANA, displayName: "Ana" },
    ]);
  });

  it("goes to the person of a connect() too", () => {
    const { room, events } = expectAccepted(connect(vacantRoom(), BETO, LATER));
    expect(room.facilitatorId).toBe(BETO);
    expect(events).toEqual([
      { type: "participantReconnected", participantId: BETO },
      { type: "facilitatorChanged", participantId: BETO, displayName: "Beto" },
    ]);
  });

  it("goes to a former member who re-enters", () => {
    const room: Room = { ...roomWithFormerBeto(), facilitatorId: null };
    const result = expectAccepted(
      join(
        room,
        params({
          participantId: "participant-beto-2",
          presentedToken: BETO_TOKEN,
          displayName: undefined,
        }),
      ),
    );
    expect(result.room.facilitatorId).toBe("participant-beto-2");
    expect(result.events.at(-1)).toEqual({
      type: "facilitatorChanged",
      participantId: "participant-beto-2",
      displayName: "Beto",
    });
  });

  it("is not given when someone already holds it", () => {
    const { room, events } = expectAccepted(join(roomWithAna(), params()));
    expect(room.facilitatorId).toBe(ANA);
    expect(events.map((e) => e.type)).toEqual(["participantJoined"]);
  });
});
