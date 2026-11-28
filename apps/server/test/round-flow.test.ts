import type { RoomView } from "@planning-poker/domain";
import { afterEach, beforeEach, expect, it } from "vitest";
import { createRoomAs, joinAs, record, type Member } from "./support/rooms.js";
import { emitAck, startTestServer, waitForState, type TestServer } from "./support/server.js";

let server: TestServer;
let ana: Member;
let beto: Member;
let caio: Member;
let people: Member[];
const storyIds: string[] = [];

const allWaitFor = (predicate: (view: RoomView) => boolean) =>
  Promise.all(people.map((m) => waitForState(m.client, predicate)));

const titleOf = (view: RoomView, id: string | undefined) => view.stories.find((s) => s.id === id);

beforeEach(async () => {
  server = await startTestServer();
  ana = await createRoomAs(server.url, "Ana");
  beto = await joinAs(server.url, ana.roomId, "Beto");
  caio = await joinAs(server.url, ana.roomId, "Caio");
  people = [ana, beto, caio];
  storyIds.length = 0;

  const queued = allWaitFor((v) => v.stories.length === 3);
  for (const [title, description] of [
    ["Login", null],
    ["Cadastro", "Formulário de cadastro"],
    ["Perfil", null],
  ] as const) {
    const ack = await emitAck(ana.client, "story:add", {
      title,
      description,
      link: description === null ? null : "https://exemplo.com/cadastro",
    });
    if (!ack.ok) throw new Error(`story:add failed: ${ack.error}`);
    storyIds.push(ack.storyId);
  }
  await queued;
});

afterEach(async () => {
  for (const member of people) member.client.close();
  await server.close();
});

async function voteAndReveal(cards: readonly (3 | 5 | 8)[]): Promise<void> {
  const voted = allWaitFor(
    (v) => v.round?.status === "voting" && v.round.votedCount === cards.length,
  );
  for (const [i, card] of cards.entries()) {
    const member = people[i];
    if (member === undefined) throw new Error("not enough people");
    expect(await emitAck(member.client, "vote:cast", { card })).toEqual({ ok: true });
  }
  await voted;
  const revealed = allWaitFor((v) => v.round?.status === "revealed");
  expect(await emitAck(ana.client, "round:reveal", {})).toEqual({ ok: true });
  await revealed;
}

it("clears the votes for everyone on round:reset and announces the new round", async () => {
  await voteAndReveal([3, 5]);
  const received = people.map((m) => record(m.client));
  const reset = allWaitFor((v) => v.round?.status === "voting" && v.round.number === 2);

  expect(await emitAck(ana.client, "round:reset", {})).toEqual({ ok: true });

  for (const view of await reset) {
    expect(view.round).toEqual({ status: "voting", number: 2, votedCount: 0 });
    expect(view.participants.every((p) => !p.hasVoted)).toBe(true);
    expect(view.me?.vote).toBeNull();
  }
  for (const list of received) {
    await expect.poll(() => list.some((r) => r.kind === "event")).toBe(true);
    expect(list.find((r) => r.kind === "event")).toEqual({
      kind: "event",
      event: { type: "roundReset", roundNumber: 2 },
    });
  }
});

it("records the final estimate and moves everyone to the next pending story", async () => {
  await voteAndReveal([5, 5]);
  const advanced = allWaitFor((v) => v.currentStory?.id === storyIds[1]);

  expect(await emitAck(ana.client, "story:finalize", { estimate: 5 })).toEqual({ ok: true });

  for (const view of await advanced) {
    expect(titleOf(view, storyIds[0])).toMatchObject({ status: "estimated", finalEstimate: 5 });
    expect(titleOf(view, storyIds[1])).toMatchObject({ status: "current" });
    expect(view.currentStory).toEqual({
      id: storyIds[1],
      title: "Cadastro",
      description: "Formulário de cadastro",
      link: "https://exemplo.com/cadastro",
    });
    expect(view.round).toEqual({ status: "voting", number: 1, votedCount: 0 });
  }
});

it("refuses story:finalize before the reveal and to anyone but the facilitator", async () => {
  expect(await emitAck(ana.client, "story:finalize", { estimate: 5 })).toEqual({
    ok: false,
    error: "ROUND_NOT_REVEALED",
  });
  await voteAndReveal([5]);
  expect(await emitAck(beto.client, "story:finalize", { estimate: 5 })).toEqual({
    ok: false,
    error: "NOT_FACILITATOR",
  });
  expect(await emitAck(ana.client, "story:finalize", { estimate: "?" as unknown as 5 })).toEqual({
    ok: false,
    error: "INVALID_ESTIMATE",
  });
});

it("records a skipped story as having no estimate", async () => {
  const advanced = allWaitFor((v) => v.currentStory?.id === storyIds[1]);

  expect(await emitAck(ana.client, "story:skip", {})).toEqual({ ok: true });

  for (const view of await advanced) {
    expect(titleOf(view, storyIds[0])).toMatchObject({ status: "skipped", finalEstimate: null });
  }
});

it("answers story:get to the facilitator only, without broadcasting any state", async () => {
  const received = people.map((m) => record(m.client));

  expect(await emitAck(ana.client, "story:get", { storyId: storyIds[1] ?? "" })).toEqual({
    ok: true,
    story: {
      id: storyIds[1],
      title: "Cadastro",
      description: "Formulário de cadastro",
      link: "https://exemplo.com/cadastro",
    },
  });
  expect(await emitAck(beto.client, "story:get", { storyId: storyIds[1] ?? "" })).toEqual({
    ok: false,
    error: "NOT_FACILITATOR",
  });
  expect(await emitAck(ana.client, "story:get", { storyId: "nope" })).toEqual({
    ok: false,
    error: "STORY_NOT_FOUND",
  });

  // A later accepted command proves the channel is live; nothing came before it.
  const marker = allWaitFor((v) => v.stories.length === 4);
  expect((await emitAck(ana.client, "story:add", { title: "Marcador" })).ok).toBe(true);
  await marker;
  for (const list of received) {
    expect(list[0]?.kind).toBe("state");
    expect(list.filter((r) => r.kind === "state")).toHaveLength(1);
  }
});

it("shows edits and removals of pending stories to everyone", async () => {
  const edited = allWaitFor((v) => titleOf(v, storyIds[2])?.title === "Perfil do usuário");
  expect(
    await emitAck(ana.client, "story:update", {
      storyId: storyIds[2] ?? "",
      title: "Perfil do usuário",
      description: "Foto e nome",
      link: null,
    }),
  ).toEqual({ ok: true });
  await edited;
  expect(await emitAck(ana.client, "story:get", { storyId: storyIds[2] ?? "" })).toMatchObject({
    ok: true,
    story: { title: "Perfil do usuário", description: "Foto e nome", link: null },
  });

  const removed = allWaitFor((v) => v.stories.length === 2);
  expect(await emitAck(ana.client, "story:remove", { storyId: storyIds[2] ?? "" })).toEqual({
    ok: true,
  });
  for (const view of await removed) {
    expect(view.stories.map((s) => s.id)).toEqual(storyIds.slice(0, 2));
  }

  expect(await emitAck(ana.client, "story:remove", { storyId: storyIds[0] ?? "" })).toEqual({
    ok: false,
    error: "STORY_NOT_EDITABLE",
  });
  expect(await emitAck(caio.client, "story:remove", { storyId: storyIds[1] ?? "" })).toEqual({
    ok: false,
    error: "NOT_FACILITATOR",
  });
});

it("refuses malformed payloads with INVALID_PAYLOAD", async () => {
  for (const [event, payload] of [
    ["story:update", { storyId: storyIds[1], title: 42 }],
    ["story:update", { title: "Sem id" }],
    ["story:remove", {}],
    ["story:get", { storyId: 7 }],
    ["story:finalize", {}],
    ["round:reset", null],
    ["story:skip", []],
  ] as const) {
    const ack = await emitAck(ana.client, event as "story:remove", payload as never);
    expect(ack, event).toEqual({ ok: false, error: "INVALID_PAYLOAD" });
  }
});
