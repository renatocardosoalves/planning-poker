/**
 * Latency measurement (Principle III, SC-003, SC-007, research R10): the time from a client's
 * emit to the arrival of the matching room:state at every other client of the room, with
 * 30 real socket.io clients. All clients share this process, so performance.now() is a single
 * time base. Actions are sequential and the ManualClock moves 50 ms per action, the pace of
 * at most 20 events per second that the per-socket limit allows.
 */
import { performance } from "node:perf_hooks";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createRoomAs, joinAs, type Member } from "./support/rooms.js";
import {
  connectClient,
  emitAck,
  startTestServer,
  waitForState,
  type TestClient,
  type TestServer,
} from "./support/server.js";

const P95_LIMIT_MS = 300;
const WARM_UP = 5;
const ACTION_PACE_MS = 50;

let server: TestServer;
let members: Member[] = [];

beforeEach(async () => {
  server = await startTestServer();
  members = [];
});

afterEach(async () => {
  for (const member of members) member.client.close();
  await server.close();
});

function percentile(samples: readonly number[], fraction: number): number {
  const sorted = [...samples].sort((a, b) => a - b);
  const index = Math.max(0, Math.ceil(fraction * sorted.length) - 1);
  return sorted[index] ?? Number.NaN;
}

function report(label: string, samples: readonly number[]): number {
  const p95 = percentile(samples, 0.95);
  console.log(
    `[latency] ${label}: n=${String(samples.length)} ` +
      `p50=${percentile(samples, 0.5).toFixed(1)}ms p95=${p95.toFixed(1)}ms ` +
      `max=${Math.max(...samples).toFixed(1)}ms`,
  );
  return p95;
}

/** Resolves with each receiver's delay once all of them got a room:state of `version`. */
function deliveries(receivers: readonly TestClient[], version: number, start: () => number) {
  return Promise.all(
    receivers.map(async (client) => {
      await waitForState(client, (view) => view.version >= version, 5_000);
      return performance.now() - start();
    }),
  );
}

async function roomOf(size: number): Promise<Member> {
  const ana = await createRoomAs(server.url, "Ana");
  members.push(ana);
  for (let i = 2; i <= size; i++) {
    members.push(await joinAs(server.url, ana.roomId, `Pessoa ${String(i)}`));
  }
  return ana;
}

async function currentVersion(member: Member): Promise<number> {
  const ack = await emitAck(member.client, "room:join", {
    roomId: member.roomId,
    token: member.token,
  });
  if (!ack.ok) throw new Error(ack.error);
  return ack.view.version;
}

describe("latency, typical room (SC-003, SC-007)", () => {
  it("delivers votes to the other 29 people with p95 below 300 ms", async () => {
    const ana = await roomOf(30);
    const storyAdded = await emitAck(ana.client, "story:add", { title: "Login com e-mail" });
    expect(storyAdded.ok).toBe(true);
    const voter = members[1];
    if (voter === undefined) throw new Error("missing voter");
    const receivers = members.filter((m) => m !== voter).map((m) => m.client);
    let version = await currentVersion(voter);

    const samples: number[] = [];
    for (let i = 0; i < WARM_UP + 100; i++) {
      server.clock.advance(ACTION_PACE_MS);
      version += 1;
      let startedAt = 0;
      const arrived = deliveries(receivers, version, () => startedAt);
      startedAt = performance.now();
      const ack = await (i % 2 === 0
        ? emitAck(voter.client, "vote:cast", { card: 5 })
        : emitAck(voter.client, "vote:retract", {}));
      expect(ack).toEqual({ ok: true });
      const delays = await arrived;
      if (i >= WARM_UP) samples.push(...delays);
    }

    expect(samples).toHaveLength(100 * 29);
    expect(report("vote (30 people)", samples)).toBeLessThan(P95_LIMIT_MS);
  });

  it("shows each new person to everyone present with p95 below 300 ms", async () => {
    const ana = await roomOf(10);
    let version = await currentVersion(ana);

    const samples: number[] = [];
    for (let i = 11; i <= 30; i++) {
      server.clock.advance(ACTION_PACE_MS);
      const client = await connectClient(server.url);
      const receivers = members.map((m) => m.client);
      version += 1;
      let startedAt = 0;
      const arrived = deliveries(receivers, version, () => startedAt);
      startedAt = performance.now();
      const ack = await emitAck(client, "room:join", {
        roomId: ana.roomId,
        displayName: `Pessoa ${String(i)}`,
      });
      if (!ack.ok || ack.token === undefined || ack.view.me === null) {
        throw new Error("join failed");
      }
      samples.push(...(await arrived));
      members.push({
        client,
        participantId: ack.view.me.participantId,
        token: ack.token,
        roomId: ana.roomId,
      });
    }

    expect(members).toHaveLength(30);
    expect(report("join (10 → 30 people)", samples)).toBeLessThan(P95_LIMIT_MS);
  });
});
