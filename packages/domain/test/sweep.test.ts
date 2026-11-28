import { describe, expect, it } from "vitest";
import { connect, disconnect, join } from "../src/presence.js";
import type { Room } from "../src/room.js";
import { sweep } from "../src/sweep.js";
import { ANA, BETO, NOW, apply, expectAccepted, roomWithAnaAndBeto } from "./support/rooms.js";

const GRACE_MS = 120_000;
const IDLE_TTL_MS = 43_200_000;
const OPTIONS = { graceMs: GRACE_MS, idleTtlMs: IDLE_TTL_MS } as const;
const CAIO = "participant-caio";

/** Ana (facilitator), Beto and Caio, in this join order, all connected, with a current story. */
function roomWithThree(): Room {
  let room = roomWithAnaAndBeto();
  room = expectAccepted(
    join(room, { participantId: CAIO, token: "c".repeat(43), displayName: "Caio", now: NOW }),
  ).room;
  return apply(room, ANA, { type: "story:add", storyId: "s1", input: { title: "Login" } });
}

function gone(room: Room, participantId: string, at = NOW): Room {
  return expectAccepted(disconnect(room, participantId, at)).room;
}

function ids(room: Room): string[] {
  return room.participants.map((p) => p.id);
}

describe("sweep: grace period of disconnected people (FR-032, R6)", () => {
  it("keeps someone disconnected for 119,999 ms", () => {
    const room = gone(roomWithThree(), BETO);

    const result = sweep(room, NOW + GRACE_MS - 1, OPTIONS);

    expect(result).toEqual({ room, events: [], expired: false });
  });

  it("removes someone disconnected for exactly 120,000 ms and remembers the last name", () => {
    const room = gone(roomWithThree(), BETO);

    const { room: next, events } = sweep(room, NOW + GRACE_MS, OPTIONS);

    expect(ids(next)).toEqual([ANA, CAIO]);
    expect(next.formerMembers.get("b".repeat(43))).toEqual({ lastDisplayName: "Beto" });
    expect(events).toEqual([{ type: "participantLeft", participantId: BETO, displayName: "Beto" }]);
    expect(next.version).toBe(room.version + 1);
  });

  it("does not count a removal as activity", () => {
    const room = gone(roomWithThree(), BETO);
    expect(sweep(room, NOW + GRACE_MS, OPTIONS).room.lastActivityAt).toBe(room.lastActivityAt);
  });

  it("never removes a connected person, however long ago they joined", () => {
    const room = roomWithThree();
    expect(sweep(room, NOW + IDLE_TTL_MS - 1, OPTIONS)).toEqual({
      room,
      events: [],
      expired: false,
    });
  });

  it("removes several people in the same sweep, in join order", () => {
    let room = gone(roomWithThree(), CAIO);
    room = gone(room, BETO, NOW + 10);

    const { room: next, events } = sweep(room, NOW + 10 + GRACE_MS, OPTIONS);

    expect(ids(next)).toEqual([ANA]);
    expect(events).toEqual([
      { type: "participantLeft", participantId: BETO, displayName: "Beto" },
      { type: "participantLeft", participantId: CAIO, displayName: "Caio" },
    ]);
  });

  it("drops the hidden vote of the removed person while voting", () => {
    let room = apply(roomWithThree(), BETO, { type: "vote:cast", card: 5 });
    room = apply(room, ANA, { type: "vote:cast", card: 3 });
    room = gone(room, BETO);

    const { room: next } = sweep(room, NOW + GRACE_MS, OPTIONS);

    expect(next.round?.votes.has(BETO)).toBe(false);
    expect(next.round?.votes.get(ANA)).toBe(3);
  });

  it("keeps the votes already revealed", () => {
    let room = apply(roomWithThree(), BETO, { type: "vote:cast", card: 5 });
    room = apply(room, ANA, { type: "round:reveal" });
    room = gone(room, BETO);

    const { room: next } = sweep(room, NOW + GRACE_MS, OPTIONS);

    expect(next.round?.status).toBe("revealed");
    expect(next.round?.revealed?.votes).toEqual([
      { participantId: BETO, displayName: "Beto", card: 5 },
    ]);
  });
});

describe("sweep: facilitator transfer (FR-032a, R7)", () => {
  it("gives the role to the connected person with the lowest joinSeq", () => {
    const room = gone(roomWithThree(), ANA);

    const { room: next, events } = sweep(room, NOW + GRACE_MS, OPTIONS);

    expect(next.facilitatorId).toBe(BETO);
    expect(events).toEqual([
      { type: "participantLeft", participantId: ANA, displayName: "Ana" },
      { type: "facilitatorChanged", participantId: BETO, displayName: "Beto" },
    ]);
  });

  it("skips people disconnected within the grace period", () => {
    let room = gone(roomWithThree(), ANA);
    room = gone(room, BETO, NOW + 60_000);

    const { room: next, events } = sweep(room, NOW + GRACE_MS, OPTIONS);

    expect(ids(next)).toEqual([BETO, CAIO]);
    expect(next.facilitatorId).toBe(CAIO);
    expect(events.at(-1)).toEqual({
      type: "facilitatorChanged",
      participantId: CAIO,
      displayName: "Caio",
    });
  });

  it("leaves the role vacant when nobody is connected", () => {
    let room = gone(roomWithThree(), ANA);
    room = gone(room, BETO, NOW + 60_000);
    room = gone(room, CAIO, NOW + 60_000);

    const { room: next, events } = sweep(room, NOW + GRACE_MS, OPTIONS);

    expect(next.facilitatorId).toBeNull();
    expect(events).toEqual([{ type: "participantLeft", participantId: ANA, displayName: "Ana" }]);
  });

  it("keeps the facilitator when someone else is removed", () => {
    const room = gone(roomWithThree(), CAIO);
    const { room: next, events } = sweep(room, NOW + GRACE_MS, OPTIONS);
    expect(next.facilitatorId).toBe(ANA);
    expect(events.map((e) => e.type)).toEqual(["participantLeft"]);
  });

  it("never yields two facilitators, and the role always points to someone in the list", () => {
    let room = gone(roomWithThree(), ANA);
    room = sweep(room, NOW + GRACE_MS, OPTIONS).room;
    // Ana comes back as a regular participant; Beto keeps the role.
    room = expectAccepted(
      join(room, {
        participantId: "participant-ana-2",
        token: "n".repeat(43),
        presentedToken: "a".repeat(43),
        now: NOW + GRACE_MS + 1,
      }),
    ).room;
    room = expectAccepted(connect(room, BETO, NOW + GRACE_MS + 2)).room;

    expect(room.facilitatorId).toBe(BETO);
    expect(ids(room)).toContain(room.facilitatorId);
  });
});

describe("sweep: room expiration (FR-040, R6)", () => {
  it("is not expired 1 ms before 12 hours without activity", () => {
    const room = roomWithThree();
    expect(sweep(room, room.lastActivityAt + IDLE_TTL_MS - 1, OPTIONS).expired).toBe(false);
  });

  it("is expired after exactly 12 hours without activity", () => {
    const room = roomWithThree();
    expect(sweep(room, room.lastActivityAt + IDLE_TTL_MS, OPTIONS).expired).toBe(true);
  });

  it("also expires an ended session", () => {
    const room = apply(roomWithThree(), ANA, { type: "session:end" });
    expect(sweep(room, room.lastActivityAt + IDLE_TTL_MS, OPTIONS).expired).toBe(true);
    expect(sweep(room, room.lastActivityAt + IDLE_TTL_MS - 1, OPTIONS).expired).toBe(false);
  });

  it("does not change the version when nothing changes", () => {
    const room = roomWithThree();
    const result = sweep(room, NOW + 5_000, OPTIONS);
    expect(result.room).toBe(room);
    expect(result.room.version).toBe(room.version);
  });
});
