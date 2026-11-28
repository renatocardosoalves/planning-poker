import { MAX_PARTICIPANTS } from "@planning-poker/domain";
import { afterEach, describe, expect, it } from "vitest";
import { createRoomAs, joinAs, record } from "./support/rooms.js";
import {
  connectClient,
  emitAck,
  startTestServer,
  waitForState,
  type TestClient,
  type TestServer,
} from "./support/server.js";

let server: TestServer;
const clients: TestClient[] = [];

async function start(overrides: Parameters<typeof startTestServer>[0] = {}): Promise<string> {
  server = await startTestServer(overrides);
  return server.url;
}

async function client(): Promise<TestClient> {
  const created = await connectClient(server.url);
  clients.push(created);
  return created;
}

afterEach(async () => {
  for (const c of clients.splice(0)) c.close();
  await server.close();
});

/** Room created by Ana, plus `count - 1` people, so the list has `count` people. */
async function roomWith(count: number) {
  const ana = await createRoomAs(server.url, "Ana");
  clients.push(ana.client);
  for (let i = 2; i <= count; i++) {
    const member = await joinAs(server.url, ana.roomId, `Pessoa ${String(i)}`);
    clients.push(member.client);
  }
  return ana;
}

describe("room:create (FR-001, FR-002)", () => {
  it("creates a room with a 128-bit id and makes the creator its facilitator", async () => {
    await start();
    const ana = await client();

    const ack = await emitAck(ana, "room:create", { displayName: "Ana" });

    if (!ack.ok) throw new Error(ack.error);
    expect(ack.roomId).toMatch(/^[A-Za-z0-9_-]{22}$/);
    expect(ack.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(ack.view.roomId).toBe(ack.roomId);
    expect(ack.view.me).toEqual({
      participantId: ack.view.facilitatorId,
      isFacilitator: true,
      vote: null,
    });
    expect(ack.view.participants).toEqual([
      {
        id: ack.view.facilitatorId,
        displayName: "Ana",
        isFacilitator: true,
        connected: true,
        hasVoted: false,
      },
    ]);
  });

  it("refuses an invalid name with INVALID_NAME", async () => {
    await start();
    expect(await emitAck(await client(), "room:create", { displayName: "  " })).toEqual({
      ok: false,
      error: "INVALID_NAME",
    });
  });

  it("refuses new rooms with SERVER_BUSY once the instance is at its room limit", async () => {
    await start({ maxRooms: 1 });
    await emitAck(await client(), "room:create", { displayName: "Ana" });
    expect(await emitAck(await client(), "room:create", { displayName: "Beto" })).toEqual({
      ok: false,
      error: "SERVER_BUSY",
    });
  });

  it("limits room creation per IP with RATE_LIMITED", async () => {
    await start({ roomCreatePerMinutePerIp: 2 });
    const ana = await client();
    await emitAck(ana, "room:create", { displayName: "Ana" });
    await emitAck(await client(), "room:create", { displayName: "Ana" });
    expect(await emitAck(await client(), "room:create", { displayName: "Ana" })).toEqual({
      ok: false,
      error: "RATE_LIMITED",
    });
  });
});

describe("room:peek", () => {
  it("reports open, full and not_found rooms", async () => {
    await start();
    const ana = await roomWith(1);
    const visitor = await client();

    expect(await emitAck(visitor, "room:peek", { roomId: ana.roomId })).toEqual({
      ok: true,
      status: "open",
    });
    expect(await emitAck(visitor, "room:peek", { roomId: "x".repeat(22) })).toEqual({
      ok: true,
      status: "not_found",
    });

    for (let i = 2; i <= MAX_PARTICIPANTS; i++) {
      clients.push((await joinAs(server.url, ana.roomId, `Pessoa ${String(i)}`)).client);
    }
    expect(await emitAck(visitor, "room:peek", { roomId: ana.roomId })).toEqual({
      ok: true,
      status: "full",
    });
  });
});

describe("room:join (FR-003, FR-004, FR-007, FR-031)", () => {
  it("asks for a name when there is no known token", async () => {
    await start();
    const ana = await roomWith(1);
    expect(await emitAck(await client(), "room:join", { roomId: ana.roomId })).toEqual({
      ok: false,
      error: "NAME_REQUIRED",
    });
    expect(
      await emitAck(await client(), "room:join", { roomId: ana.roomId, token: "z".repeat(43) }),
    ).toEqual({ ok: false, error: "NAME_REQUIRED" });
  });

  it("refuses unknown rooms with ROOM_NOT_FOUND", async () => {
    await start();
    expect(
      await emitAck(await client(), "room:join", { roomId: "x".repeat(22), displayName: "Beto" }),
    ).toEqual({ ok: false, error: "ROOM_NOT_FOUND" });
  });

  it("adds a new person and sends everyone the new state, then the participantJoined event", async () => {
    await start();
    const ana = await roomWith(1);
    const anaReceived = record(ana.client);
    const beto = await client();
    const anaSeesBeto = waitForState(ana.client, (view) => view.participants.length === 2);

    const ack = await emitAck(beto, "room:join", { roomId: ana.roomId, displayName: "Beto" });

    if (!ack.ok) throw new Error(ack.error);
    expect(ack.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(ack.token).not.toBe(ana.token);
    expect(ack.view.me?.isFacilitator).toBe(false);
    await anaSeesBeto;
    const betoId = ack.view.me?.participantId;
    await expect.poll(() => anaReceived.length).toBeGreaterThanOrEqual(2);
    expect(anaReceived.map((r) => r.kind)).toEqual(["state", "event"]);
    expect(anaReceived[1]).toEqual({
      kind: "event",
      event: { type: "participantJoined", participantId: betoId, displayName: "Beto" },
    });
  });

  it("refuses a name already in the list with NAME_TAKEN, case-insensitively", async () => {
    await start();
    const ana = await roomWith(1);
    expect(
      await emitAck(await client(), "room:join", { roomId: ana.roomId, displayName: "ANA" }),
    ).toEqual({ ok: false, error: "NAME_TAKEN" });
  });

  it(`refuses person number ${String(MAX_PARTICIPANTS + 1)} with ROOM_FULL`, async () => {
    await start();
    const ana = await roomWith(MAX_PARTICIPANTS);
    expect(
      await emitAck(await client(), "room:join", { roomId: ana.roomId, displayName: "Extra" }),
    ).toEqual({ ok: false, error: "ROOM_FULL" });
  });

  it("does not count a second connection when the same socket joins again with its token", async () => {
    await start();
    const ana = await roomWith(1);
    const beto = await joinAs(server.url, ana.roomId, "Beto");
    clients.push(beto.client);

    const again = await emitAck(beto.client, "room:join", {
      roomId: ana.roomId,
      token: beto.token,
    });
    expect(again.ok).toBe(true);

    const anaSeesBetoLeave = waitForState(ana.client, (view) =>
      view.participants.some((p) => p.id === beto.participantId && !p.connected),
    );
    beto.client.close();
    await anaSeesBetoLeave;
  });

  it("restores the same person when a new socket joins with their token", async () => {
    await start();
    const ana = await roomWith(1);
    const beto = await joinAs(server.url, ana.roomId, "Beto");
    clients.push(beto.client);
    beto.client.close();
    await waitForState(ana.client, (view) =>
      view.participants.some((p) => p.id === beto.participantId && !p.connected),
    );

    const ack = await emitAck(await client(), "room:join", {
      roomId: ana.roomId,
      token: beto.token,
    });

    if (!ack.ok) throw new Error(ack.error);
    expect(ack.view.me?.participantId).toBe(beto.participantId);
    expect(ack.view.participants.find((p) => p.id === beto.participantId)?.connected).toBe(true);
  });
});

describe("protocol guards", () => {
  it("answers NOT_JOINED to commands sent before room:join", async () => {
    await start();
    expect(await emitAck(await client(), "vote:cast", { card: 5 })).toEqual({
      ok: false,
      error: "NOT_JOINED",
    });
  });

  it("answers INVALID_PAYLOAD to malformed payloads", async () => {
    await start();
    const ana = await roomWith(1);
    const visitor = await client();
    const malformed = [
      emitAck(visitor, "room:create", { displayName: 42 } as never),
      emitAck(visitor, "room:peek", {} as never),
      emitAck(visitor, "room:join", { roomId: ana.roomId, displayName: ["Beto"] } as never),
      emitAck(ana.client, "story:add", { title: 7 } as never),
      emitAck(ana.client, "story:add", { title: "Ok", link: 3 } as never),
      emitAck(ana.client, "vote:cast", "5" as never),
    ];
    for (const ack of await Promise.all(malformed)) {
      expect(ack).toEqual({ ok: false, error: "INVALID_PAYLOAD" });
    }
  });
});
