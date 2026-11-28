import { afterEach, beforeEach, expect, it } from "vitest";
import { createRoomAs, joinAs, type Member } from "./support/rooms.js";
import {
  connectClient,
  emitAck,
  startTestServer,
  type TestClient,
  type TestServer,
} from "./support/server.js";

const IDLE_TTL_MS = 43_200_000;

let server: TestServer;
let ana: Member;
let beto: Member;
const clients: TestClient[] = [];

beforeEach(async () => {
  server = await startTestServer();
  ana = await createRoomAs(server.url, "Ana");
  beto = await joinAs(server.url, ana.roomId, "Beto");
  clients.length = 0;
  clients.push(ana.client, beto.client);
});

afterEach(async () => {
  for (const client of clients) client.close();
  await server.close();
});

async function visitor(): Promise<TestClient> {
  const client = await connectClient(server.url);
  clients.push(client);
  return client;
}

/** Records, for a client, whether it got room:expired and then lost its connection. */
function watchExpiry(client: TestClient) {
  const seen = { expired: false, disconnectedAfterExpired: false };
  client.on("room:expired", () => {
    seen.expired = true;
  });
  client.on("disconnect", () => {
    if (seen.expired) seen.disconnectedAfterExpired = true;
  });
  return seen;
}

async function peek(): Promise<unknown> {
  return emitAck(await visitor(), "room:peek", { roomId: ana.roomId });
}

it("discards the room after 12 hours without activity, telling and disconnecting its sockets", async () => {
  const watched = [ana, beto].map((m) => watchExpiry(m.client));

  server.clock.advance(IDLE_TTL_MS - 1);
  expect(server.app.registry.get(ana.roomId)).toBeDefined();
  expect(watched.every((w) => !w.expired)).toBe(true);

  server.clock.advance(1);

  for (const w of watched) {
    await expect.poll(() => w.disconnectedAfterExpired).toBe(true);
  }
  expect(server.app.registry.get(ana.roomId)).toBeUndefined();
  expect(server.app.registry.socketsOf(ana.roomId).size).toBe(0);
  expect(await peek()).toEqual({ ok: true, status: "not_found" });
});

it("postpones the expiration with activity 1 ms before the limit", async () => {
  expect((await emitAck(ana.client, "story:add", { title: "Login" })).ok).toBe(true);
  server.clock.advance(IDLE_TTL_MS - 1);
  expect(await emitAck(beto.client, "vote:cast", { card: 5 })).toEqual({ ok: true });

  server.clock.advance(1);
  expect(await peek()).toEqual({ ok: true, status: "open" });

  server.clock.advance(IDLE_TTL_MS - 2);
  expect(await peek()).toEqual({ ok: true, status: "open" });
  // The limit is now reached; the sweeper runs once per second (R6: ±1 s precision).
  server.clock.advance(1_000);
  expect(await peek()).toEqual({ ok: true, status: "not_found" });
});

it("keeps an ended session alive while visitors open it, and discards it 12 h after the last one", async () => {
  expect(await emitAck(ana.client, "session:end", {})).toEqual({ ok: true });
  ana.client.close();
  beto.client.close();
  const reader = await visitor();
  const elevenHours = 11 * 60 * 60 * 1000;

  for (let i = 0; i < 3; i++) {
    server.clock.advance(elevenHours);
    const ack = await emitAck(reader, "room:join", { roomId: ana.roomId });
    expect(ack.ok, `access ${String(i + 1)}`).toBe(true);
  }

  const expired = watchExpiry(reader);
  server.clock.advance(IDLE_TTL_MS);
  await expect.poll(() => expired.disconnectedAfterExpired).toBe(true);
  expect(await peek()).toEqual({ ok: true, status: "not_found" });
});
