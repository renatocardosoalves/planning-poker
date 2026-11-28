import type { RoomView } from "@planning-poker/domain";
import { afterEach, beforeEach, expect, it } from "vitest";
import { createRoomAs, joinAs, record, type Member } from "./support/rooms.js";
import { emitAck, startTestServer, waitForState, type TestServer } from "./support/server.js";

let server: TestServer;
let ana: Member;
let people: Member[];

const isRevealed = (view: RoomView) => view.round?.status === "revealed";

beforeEach(async () => {
  server = await startTestServer();
  ana = await createRoomAs(server.url, "Ana");
  people = [ana];
  for (const name of ["Beto", "Caio", "Duda"]) {
    people.push(await joinAs(server.url, ana.roomId, name));
  }
  const storyShown = people.map((m) => waitForState(m.client, (v) => v.currentStory !== null));
  expect((await emitAck(ana.client, "story:add", { title: "Login com e-mail" })).ok).toBe(true);
  await Promise.all(storyShown);
});

afterEach(async () => {
  for (const member of people) member.client.close();
  await server.close();
});

async function vote(cards: readonly (3 | 5 | 8 | "?" | "☕")[]): Promise<void> {
  const allVoted = people.map((m) =>
    waitForState(
      m.client,
      (v) => v.round?.status === "voting" && v.round.votedCount === cards.length,
    ),
  );
  for (const [i, card] of cards.entries()) {
    const member = people[i];
    if (member === undefined) throw new Error("not enough people");
    expect(await emitAck(member.client, "vote:cast", { card })).toEqual({ ok: true });
  }
  await Promise.all(allVoted);
}

it("shows everyone the same votes and result, state first and then the event", async () => {
  await vote([3, 5, 5, "?"]);
  const received = people.map((m) => record(m.client));
  const revealedViews = people.map((m) => waitForState(m.client, isRevealed));

  expect(await emitAck(ana.client, "round:reveal", {})).toEqual({ ok: true });

  const views = await Promise.all(revealedViews);
  const [first] = views;
  if (first?.round?.status !== "revealed") throw new Error("not revealed");
  expect(first.round.votes.map((v) => [v.displayName, v.card])).toEqual([
    ["Ana", 3],
    ["Beto", 5],
    ["Caio", 5],
    ["Duda", "?"],
  ]);
  expect(first.round.result.average).toBeCloseTo(13 / 3, 10);
  expect(first.round.result.distribution).toEqual([
    { card: 3, count: 1 },
    { card: 5, count: 2 },
    { card: "?", count: 1 },
  ]);
  expect(first.round.result.consensus).toBeNull();
  for (const view of views) expect(view.round).toEqual(first.round);

  for (const list of received) {
    await expect.poll(() => list.some((r) => r.kind === "event")).toBe(true);
    const kinds = list.map((r) =>
      r.kind === "event" ? `event:${r.event.type}` : `state:${String(r.view.round?.status)}`,
    );
    expect(kinds).toEqual(["state:revealed", "event:votesRevealed"]);
  }
});

it("refuses the reveal to anyone but the facilitator", async () => {
  await vote([3]);
  const beto = people[1];
  if (beto === undefined) throw new Error("missing Beto");
  expect(await emitAck(beto.client, "round:reveal", {})).toEqual({
    ok: false,
    error: "NOT_FACILITATOR",
  });
});

it("refuses the reveal while nobody has voted", async () => {
  expect(await emitAck(ana.client, "round:reveal", {})).toEqual({ ok: false, error: "NO_VOTES" });
});

it("gives everyone one single result when a vote races the reveal", async () => {
  await vote([3, 5]);
  const beto = people[1];
  if (beto === undefined) throw new Error("missing Beto");
  const revealedViews = people.map((m) => waitForState(m.client, isRevealed));

  const [revealAck, voteAck] = await Promise.all([
    emitAck(ana.client, "round:reveal", {}),
    emitAck(beto.client, "vote:cast", { card: 8 }),
  ]);

  expect(revealAck).toEqual({ ok: true });
  const views = await Promise.all(revealedViews);
  for (const view of views) expect(view.round).toEqual(views[0]?.round);
  const betoCard =
    views[0]?.round?.status === "revealed"
      ? views[0].round.votes.find((v) => v.participantId === beto.participantId)?.card
      : undefined;
  // Whatever arrived first wins, and the outcome is consistent with the vote's ack.
  if (voteAck.ok) expect(betoCard).toBe(8);
  else {
    expect(voteAck).toEqual({ ok: false, error: "ROUND_REVEALED" });
    expect(betoCard).toBe(5);
  }
});
