import type { RoomView } from "@planning-poker/domain";
import { afterEach, beforeEach, expect, it } from "vitest";
import { createRoomAs, joinAs, record, type Member, type Received } from "./support/rooms.js";
import { emitAck, startTestServer, waitForState, type TestServer } from "./support/server.js";

let server: TestServer;
let ana: Member;
let beto: Member;
let caio: Member;

beforeEach(async () => {
  server = await startTestServer();
  ana = await createRoomAs(server.url, "Ana");
  beto = await joinAs(server.url, ana.roomId, "Beto");
  caio = await joinAs(server.url, ana.roomId, "Caio");
  const everyoneSeesStory = [ana, beto, caio].map((m) =>
    waitForState(m.client, (view) => view.currentStory !== null),
  );
  const ack = await emitAck(ana.client, "story:add", { title: "Login com e-mail" });
  expect(ack.ok).toBe(true);
  await Promise.all(everyoneSeesStory);
});

afterEach(async () => {
  for (const member of [ana, beto, caio]) member.client.close();
  await server.close();
});

const PARTICIPANT_KEYS = ["connected", "displayName", "hasVoted", "id", "isFacilitator"];

/** Field by field: while voting, the only vote value a view may carry is the viewer's own. */
function expectNoForeignVote(view: RoomView, viewer: Member, ownVote: unknown): void {
  expect(view.round?.status).toBe("voting");
  expect(Object.keys(view.round ?? {}).sort()).toEqual(["number", "status", "votedCount"]);
  for (const participant of view.participants) {
    expect(Object.keys(participant).sort()).toEqual(PARTICIPANT_KEYS);
  }
  expect(view.me).toEqual({
    participantId: viewer.participantId,
    isFacilitator: viewer === ana,
    vote: ownVote,
  });
}

function views(received: readonly Received[]): RoomView[] {
  return received.flatMap((r) => (r.kind === "state" ? [r.view] : []));
}

const betoHasVoted = (voted: boolean) => (view: RoomView) =>
  view.participants.some((p) => p.id === beto.participantId && p.hasVoted === voted);

it("never sends another person's vote before the reveal (FR-013, SC-004)", async () => {
  const anaReceived = record(ana.client);
  const caioReceived = record(caio.client);
  const seen = [ana, caio].map((m) => waitForState(m.client, betoHasVoted(true)));
  const betoSeesOwnVote = waitForState(beto.client, (view) => view.me?.vote === 5);

  const ack = await emitAck(beto.client, "vote:cast", { card: 5 });

  expect(ack).toEqual({ ok: true });
  await Promise.all(seen);
  const betoView = await betoSeesOwnVote;
  expectNoForeignVote(betoView, beto, 5);

  for (const [member, received] of [
    [ana, anaReceived],
    [caio, caioReceived],
  ] as const) {
    expect(views(received).length).toBeGreaterThan(0);
    for (const view of views(received)) expectNoForeignVote(view, member, null);
    // No event carries a vote either.
    for (const item of received) {
      if (item.kind === "event") expect(JSON.stringify(item.event)).not.toContain("card");
    }
  }
});

it("clears hasVoted for everyone when the vote is retracted", async () => {
  await Promise.all([
    ...[ana, caio].map((m) => waitForState(m.client, betoHasVoted(true))),
    emitAck(beto.client, "vote:cast", { card: 8 }),
  ]);
  const cleared = [ana, beto, caio].map((m) => waitForState(m.client, betoHasVoted(false)));

  expect(await emitAck(beto.client, "vote:retract", {})).toEqual({ ok: true });

  const [anaView, betoView, caioView] = await Promise.all(cleared);
  if (!anaView || !betoView || !caioView) throw new Error("missing views");
  expectNoForeignVote(anaView, ana, null);
  expectNoForeignVote(betoView, beto, null);
  expectNoForeignVote(caioView, caio, null);
  expect(anaView.round).toEqual({ status: "voting", number: 1, votedCount: 0 });
});
