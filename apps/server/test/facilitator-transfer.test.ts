import type { RoomView } from "@planning-poker/domain";
import { afterEach, beforeEach, expect, it } from "vitest";
import { createRoomAs, joinAs, record, type Member } from "./support/rooms.js";
import {
  connectClient,
  emitAck,
  startTestServer,
  waitForState,
  type TestClient,
  type TestServer,
} from "./support/server.js";

const GRACE_MS = 120_000;

let server: TestServer;
let ana: Member;
let beto: Member;
let caio: Member;
const clients: TestClient[] = [];

function person(view: RoomView, displayName: string) {
  return view.participants.find((p) => p.displayName === displayName);
}

beforeEach(async () => {
  server = await startTestServer();
  ana = await createRoomAs(server.url, "Ana");
  beto = await joinAs(server.url, ana.roomId, "Beto");
  caio = await joinAs(server.url, ana.roomId, "Caio");
  clients.length = 0;
  clients.push(ana.client, beto.client, caio.client);
});

afterEach(async () => {
  for (const client of clients) client.close();
  await server.close();
});

/** Closes a member's socket and waits until every observer sees them as disconnected. */
async function drop(member: Member, displayName: string, ...observers: Member[]): Promise<void> {
  const seen = observers.map((observer) =>
    waitForState(observer.client, (v) => person(v, displayName)?.connected === false),
  );
  member.client.close();
  await Promise.all(seen);
}

async function comeBack(member: Member) {
  const client = await connectClient(server.url);
  clients.push(client);
  const ack = await emitAck(client, "room:join", { roomId: member.roomId, token: member.token });
  if (!ack.ok) throw new Error(`room:join failed: ${ack.error}`);
  return { client, view: ack.view };
}

it("keeps the role when the facilitator comes back within 2 minutes", async () => {
  await drop(ana, "Ana", beto);
  server.clock.advance(GRACE_MS - 1_000);

  const { view } = await comeBack(ana);

  expect(view.me?.isFacilitator).toBe(true);
  expect(view.facilitatorId).toBe(ana.participantId);
});

it("gives the role to the earliest connected person after 2 minutes, and tells everyone", async () => {
  await drop(ana, "Ana", beto, caio);
  const received = [beto, caio].map((m) => record(m.client));

  server.clock.advance(GRACE_MS);

  for (const list of received) {
    await expect
      .poll(() => list.some((r) => r.kind === "event" && r.event.type === "facilitatorChanged"))
      .toBe(true);
    const state = list.find((r) => r.kind === "state");
    if (state?.kind !== "state") throw new Error("expected a room:state before the event");
    expect(state.view.facilitatorId).toBe(beto.participantId);
    expect(person(state.view, "Ana")).toBeUndefined();
    expect(list.flatMap((r) => (r.kind === "event" ? [r.event] : []))).toEqual([
      { type: "participantLeft", participantId: ana.participantId, displayName: "Ana" },
      { type: "facilitatorChanged", participantId: beto.participantId, displayName: "Beto" },
    ]);
  }

  // Beto can now act as facilitator; Ana comes back as a regular participant.
  expect((await emitAck(beto.client, "story:add", { title: "Login" })).ok).toBe(true);
  const { view } = await comeBack(ana);
  expect(view.me?.isFacilitator).toBe(false);
  expect(view.facilitatorId).toBe(beto.participantId);
  expect(view.participants.map((p) => p.displayName)).toEqual(["Beto", "Caio", "Ana"]);
});

it("skips people who are disconnected within the grace period", async () => {
  await drop(ana, "Ana", caio);
  server.clock.advance(60_000);
  await drop(beto, "Beto", caio);

  const changed = waitForState(caio.client, (v) => v.facilitatorId === caio.participantId);
  server.clock.advance(GRACE_MS - 60_000);

  const view = await changed;
  expect(person(view, "Beto")?.connected).toBe(false);
});

it("leaves the role vacant with nobody connected, and gives it to the first who connects", async () => {
  await drop(beto, "Beto", ana);
  await drop(caio, "Caio", ana);
  server.clock.advance(60_000);
  ana.client.close();
  await expect
    .poll(() => server.app.registry.get(ana.roomId)?.participants[0]?.connectionCount)
    .toBe(0);

  // Beto and Caio leave the list; Ana, still within her grace period, stays.
  server.clock.advance(GRACE_MS - 60_000);
  const room = server.app.registry.get(ana.roomId);
  expect(room?.participants.map((p) => p.displayName)).toEqual(["Ana"]);
  expect(room?.facilitatorId).toBe(ana.participantId);

  // Ana leaves too: nobody connected, so the role is vacant.
  server.clock.advance(60_000);
  expect(server.app.registry.get(ana.roomId)?.facilitatorId).toBeNull();

  // Caio is the first to come back, and takes the role.
  const { view } = await comeBack(caio);
  expect(view.me?.isFacilitator).toBe(true);
  const back = await comeBack(beto);
  expect(back.view.me?.isFacilitator).toBe(false);
});

it("gives the vacant role back to the original facilitator if she is the first to reconnect", async () => {
  await drop(beto, "Beto", ana);
  await drop(caio, "Caio", ana);
  server.clock.advance(GRACE_MS);
  ana.client.close();
  await expect
    .poll(() => server.app.registry.get(ana.roomId)?.participants[0]?.connectionCount)
    .toBe(0);
  server.clock.advance(GRACE_MS);
  expect(server.app.registry.get(ana.roomId)?.facilitatorId).toBeNull();

  const { view } = await comeBack(ana);
  expect(view.me?.isFacilitator).toBe(true);
});
