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

let server: TestServer;
let ana: Member;
let beto: Member;
let people: Member[];
const visitors: TestClient[] = [];
let currentStoryId = "";

const isEnded = (view: RoomView) => view.session === "ended";

beforeEach(async () => {
  server = await startTestServer();
  ana = await createRoomAs(server.url, "Ana");
  beto = await joinAs(server.url, ana.roomId, "Beto");
  people = [ana, beto];
  visitors.length = 0;

  // Two stories estimated in 5, a third one left current, seen by everyone.
  const settled = people.map((m) => waitForState(m.client, (v) => v.summary.total === 10));
  for (const title of ["Login", "Cadastro", "Perfil"]) {
    expect((await emitAck(ana.client, "story:add", { title })).ok).toBe(true);
  }
  for (let i = 0; i < 2; i++) {
    expect(await emitAck(ana.client, "vote:cast", { card: 5 })).toEqual({ ok: true });
    expect(await emitAck(ana.client, "round:reveal", {})).toEqual({ ok: true });
    expect(await emitAck(ana.client, "story:finalize", { estimate: 5 })).toEqual({ ok: true });
  }
  const [anaView] = await Promise.all(settled);
  currentStoryId = anaView?.currentStory?.id ?? "";
});

afterEach(async () => {
  for (const client of [...people.map((m) => m.client), ...visitors]) client.close();
  await server.close();
});

async function endSession(): Promise<void> {
  const ended = people.map((m) => waitForState(m.client, isEnded));
  expect(await emitAck(ana.client, "session:end", {})).toEqual({ ok: true });
  await Promise.all(ended);
}

async function visitor(): Promise<TestClient> {
  const client = await connectClient(server.url);
  visitors.push(client);
  return client;
}

it("shows everyone the ended session and the summary, then announces it", async () => {
  const received = people.map((m) => record(m.client));

  expect(await emitAck(ana.client, "session:end", {})).toEqual({ ok: true });

  for (const list of received) {
    await expect.poll(() => list.some((r) => r.kind === "event")).toBe(true);
    const [state, event] = list;
    if (state?.kind !== "state") throw new Error("expected room:state first");
    expect(state.view.session).toBe("ended");
    expect(state.view.summary).toEqual({
      items: [
        { storyId: expect.any(String) as string, title: "Login", finalEstimate: 5 },
        { storyId: expect.any(String) as string, title: "Cadastro", finalEstimate: 5 },
      ],
      total: 10,
    });
    expect(event).toEqual({ kind: "event", event: { type: "sessionEnded" } });
  }
});

it("refuses session:end to anyone but the facilitator", async () => {
  expect(await emitAck(beto.client, "session:end", {})).toEqual({
    ok: false,
    error: "NOT_FACILITATOR",
  });
});

it("lets a new visitor peek and read the summary without becoming a participant", async () => {
  await endSession();
  const client = await visitor();

  expect(await emitAck(client, "room:peek", { roomId: ana.roomId })).toEqual({
    ok: true,
    status: "ended",
  });
  const ack = await emitAck(client, "room:join", { roomId: ana.roomId });
  if (!ack.ok) throw new Error(ack.error);
  expect(ack.token).toBeUndefined();
  expect(ack.view.me).toBeNull();
  expect(ack.view.session).toBe("ended");
  expect(ack.view.summary.total).toBe(10);
  expect(ack.view.participants.map((p) => p.displayName)).toEqual(["Ana", "Beto"]);

  // A name is ignored too: nobody joins an ended session.
  const named = await emitAck(client, "room:join", { roomId: ana.roomId, displayName: "Caio" });
  if (!named.ok) throw new Error(named.error);
  expect(named.token).toBeUndefined();
  expect(named.view.participants).toHaveLength(2);
});

it("refuses every write command and story:get once the session has ended", async () => {
  await endSession();
  const storyId = currentStoryId;
  for (const [event, payload] of [
    ["story:add", { title: "Nova" }],
    ["story:update", { storyId, title: "X" }],
    ["story:remove", { storyId }],
    ["story:get", { storyId }],
    ["vote:cast", { card: 5 }],
    ["vote:retract", {}],
    ["round:reveal", {}],
    ["round:reset", {}],
    ["story:finalize", { estimate: 5 }],
    ["story:skip", {}],
    ["session:end", {}],
  ] as const) {
    const ack = await emitAck(ana.client, event as "story:remove", payload as never);
    expect(ack, event).toEqual({ ok: false, error: "SESSION_ENDED" });
  }
});

it("counts visitor access as activity, so the summary outlives the 12-hour idle limit", async () => {
  await endSession();
  const client = await visitor();
  const elevenHours = 11 * 60 * 60 * 1000;

  server.clock.advance(elevenHours);
  expect(await emitAck(client, "room:peek", { roomId: ana.roomId })).toMatchObject({ ok: true });
  server.clock.advance(elevenHours);
  expect((await emitAck(client, "room:join", { roomId: ana.roomId })).ok).toBe(true);
  server.clock.advance(elevenHours);

  // 33 hours after the end, but never 12 hours without access: the room is still there.
  expect(await emitAck(client, "room:peek", { roomId: ana.roomId })).toEqual({
    ok: true,
    status: "ended",
  });
});
