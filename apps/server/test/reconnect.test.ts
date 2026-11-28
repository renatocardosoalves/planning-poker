import type { RoomEvent, RoomView } from "@planning-poker/domain";
import { afterEach, beforeEach, expect, it } from "vitest";
import { createRoomAs, joinAs, type Member } from "./support/rooms.js";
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
const clients: TestClient[] = [];

function betoIn(view: RoomView) {
  return view.participants.find((p) => p.displayName === "Beto");
}

/** Resolves with the first room:event of `type`. */
function waitForEvent(client: TestClient, type: RoomEvent["type"]): Promise<RoomEvent> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`No ${type} event within 2 s`));
    }, 2_000);
    const onEvent = (event: RoomEvent): void => {
      if (event.type !== type) return;
      clearTimeout(timer);
      client.off("room:event", onEvent);
      resolve(event);
    };
    client.on("room:event", onEvent);
  });
}

beforeEach(async () => {
  server = await startTestServer();
  ana = await createRoomAs(server.url, "Ana");
  beto = await joinAs(server.url, ana.roomId, "Beto");
  clients.length = 0;
  clients.push(ana.client, beto.client);

  expect((await emitAck(ana.client, "story:add", { title: "Login" })).ok).toBe(true);
  expect(await emitAck(beto.client, "vote:cast", { card: 5 })).toEqual({ ok: true });
});

afterEach(async () => {
  for (const client of clients) client.close();
  await server.close();
});

/** Beto's connection drops; Ana sees him as disconnected. */
async function dropBeto(): Promise<void> {
  const seen = waitForState(ana.client, (v) => betoIn(v)?.connected === false);
  beto.client.close();
  await seen;
}

/** Beto opens a new socket and calls room:join with the token, as the web client does. */
async function betoComesBack(displayName?: string) {
  const client = await connectClient(server.url);
  clients.push(client);
  const ack = await emitAck(client, "room:join", {
    roomId: ana.roomId,
    token: beto.token,
    ...(displayName === undefined ? {} : { displayName }),
  });
  return { client, ack };
}

it("shows the others that Beto is disconnected, and announces it", async () => {
  const event = waitForEvent(ana.client, "participantDisconnected");
  await dropBeto();
  expect(await event).toEqual({
    type: "participantDisconnected",
    participantId: beto.participantId,
  });
});

it("restores name, role and vote when Beto comes back with the token", async () => {
  await dropBeto();
  const seen = waitForState(ana.client, (v) => betoIn(v)?.connected === true);
  const reconnected = waitForEvent(ana.client, "participantReconnected");

  const { ack } = await betoComesBack();

  if (!ack.ok) throw new Error(ack.error);
  expect(ack.token).toBe(beto.token);
  expect(ack.view.me).toEqual({
    participantId: beto.participantId,
    isFacilitator: false,
    vote: 5,
  });
  expect(betoIn(ack.view)).toMatchObject({ connected: true, hasVoted: true });
  expect(ack.view.participants).toHaveLength(2);
  await seen;
  expect(await reconnected).toEqual({
    type: "participantReconnected",
    participantId: beto.participantId,
  });
});

it("gives Beto the current state when the round was revealed while he was away", async () => {
  await dropBeto();
  expect(await emitAck(ana.client, "round:reveal", {})).toEqual({ ok: true });

  const { ack } = await betoComesBack();

  if (!ack.ok) throw new Error(ack.error);
  expect(ack.view.round).toMatchObject({
    status: "revealed",
    votes: [{ participantId: beto.participantId, displayName: "Beto", card: 5 }],
  });
});

it("gives Beto the current state when the round was reset while he was away", async () => {
  await dropBeto();
  expect(await emitAck(ana.client, "round:reset", {})).toEqual({ ok: true });

  const { ack } = await betoComesBack();

  if (!ack.ok) throw new Error(ack.error);
  expect(ack.view.round).toEqual({ status: "voting", number: 2, votedCount: 0 });
  expect(ack.view.me?.vote).toBeNull();
});

it("removes Beto after 2 minutes, then lets him re-enter with the same name and no vote", async () => {
  await dropBeto();
  const left = waitForEvent(ana.client, "participantLeft");
  const removed = waitForState(ana.client, (v) => betoIn(v) === undefined);

  server.clock.advance(GRACE_MS - 1);
  expect(inRegistry("Beto")).toBe(true);
  server.clock.advance(1);

  expect(await left).toEqual({
    type: "participantLeft",
    participantId: beto.participantId,
    displayName: "Beto",
  });
  const afterRemoval = await removed;
  expect(afterRemoval.round).toMatchObject({ status: "voting", votedCount: 0 });

  const joined = waitForEvent(ana.client, "participantJoined");
  const { ack } = await betoComesBack();

  if (!ack.ok) throw new Error(ack.error);
  expect(ack.token).toBe(beto.token);
  expect(ack.view.me).toMatchObject({ isFacilitator: false, vote: null });
  expect(ack.view.me?.participantId).not.toBe(beto.participantId);
  expect(betoIn(ack.view)).toMatchObject({ connected: true, hasVoted: false });
  expect(await joined).toMatchObject({ type: "participantJoined", displayName: "Beto" });
});

it("answers NAME_TAKEN when Beto's name was taken, and lets him in with another name", async () => {
  await dropBeto();
  const removed = waitForState(ana.client, (v) => betoIn(v) === undefined);
  server.clock.advance(GRACE_MS);
  await removed;
  const other = await joinAs(server.url, ana.roomId, "beto");
  clients.push(other.client);

  const first = await betoComesBack();
  expect(first.ack).toEqual({ ok: false, error: "NAME_TAKEN" });

  const retry = await emitAck(first.client, "room:join", {
    roomId: ana.roomId,
    token: beto.token,
    displayName: "Bia",
  });
  if (!retry.ok) throw new Error(retry.error);
  expect(retry.token).toBe(beto.token);
  expect(retry.view.participants.map((p) => p.displayName)).toEqual(["Ana", "beto", "Bia"]);
});

it("keeps a person with two tabs connected until the last tab closes", async () => {
  const { client: secondTab, ack } = await betoComesBack();
  if (!ack.ok) throw new Error(ack.error);
  expect(ack.view.me?.vote).toBe(5);

  beto.client.close();
  // The second tab is still open: Beto stays connected, and nothing is announced.
  const reset = waitForState(ana.client, (v) => v.round?.number === 2);
  expect(await emitAck(ana.client, "round:reset", {})).toEqual({ ok: true });
  expect(betoIn(await reset)?.connected).toBe(true);

  const seen = waitForState(ana.client, (v) => betoIn(v)?.connected === false);
  secondTab.close();
  await seen;
});

/** Whether someone with this name is in the list, read straight from the server's registry. */
function inRegistry(displayName: string): boolean {
  const room = server.app.registry.get(ana.roomId);
  return room?.participants.some((p) => p.displayName === displayName) ?? false;
}
