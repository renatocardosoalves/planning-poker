import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createLogger } from "../src/logger.js";
import { ManualClock } from "./support/manual-clock.js";
import { createRoomAs, joinAs, type Member } from "./support/rooms.js";
import { emitAck, startTestServer, waitForState, type TestServer } from "./support/server.js";

describe("a whole session", () => {
  let server: TestServer;
  let ana: Member;
  let beto: Member;

  beforeEach(async () => {
    server = await startTestServer();
  });

  afterEach(async () => {
    ana.client.close();
    beto.client.close();
    await server.close();
  });

  /** The whole journey of a session, so that every log call the server makes is exercised. */
  async function runJourney(): Promise<void> {
    ana = await createRoomAs(server.url, "Ana");
    beto = await joinAs(server.url, ana.roomId, "Beto");

    expect((await emitAck(ana.client, "story:add", { title: "Login com e-mail" })).ok).toBe(true);
    expect(await emitAck(ana.client, "vote:cast", { card: 5 })).toEqual({ ok: true });
    expect(await emitAck(beto.client, "vote:cast", { card: 8 })).toEqual({ ok: true });
    expect(await emitAck(ana.client, "round:reveal", {})).toEqual({ ok: true });
    expect(await emitAck(ana.client, "story:finalize", { estimate: 8 })).toEqual({ ok: true });

    const ended = waitForState(beto.client, (view) => view.session === "ended");
    expect(await emitAck(ana.client, "session:end", {})).toEqual({ ok: true });
    await ended;
  }

  it("logs no name, story, vote, room ID or token during a whole session (FR-039)", async () => {
    await runJourney();

    expect(server.logs.length).toBeGreaterThan(0);
    const secrets = [
      "Ana",
      "Beto",
      "Login com e-mail",
      '"card"',
      ana.roomId,
      ana.token,
      beto.token,
      ana.participantId,
      beto.participantId,
    ];
    for (const line of server.logs) {
      for (const secret of secrets) expect(line).not.toContain(secret);
    }
  });

  it("writes every line as JSON with ts, level, event and roomRef (R16)", async () => {
    await runJourney();

    for (const line of server.logs) {
      const entry = JSON.parse(line) as Record<string, unknown>;
      expect(entry).toEqual(
        expect.objectContaining({
          ts: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/) as string,
          level: expect.stringMatching(/^(info|warn|error)$/) as string,
          event: expect.any(String) as string,
          roomRef: expect.stringMatching(/^[0-9a-f]{8}$/) as string,
        }),
      );
      // Besides the fixed fields, only numeric counts are allowed.
      for (const [key, value] of Object.entries(entry)) {
        if (!["ts", "level", "event", "roomRef"].includes(key)) expect(typeof value).toBe("number");
      }
    }
  });
});

it("keeps roomRef on lines with no room, as null, so every line has the same fields", () => {
  const lines: string[] = [];
  const logger = createLogger({ clock: new ManualClock(), write: (line) => lines.push(line) });

  logger.info("server_started", { counts: { port: 3000 } });

  expect(lines.map((line) => JSON.parse(line) as unknown)).toEqual([
    {
      ts: expect.any(String) as string,
      level: "info",
      event: "server_started",
      roomRef: null,
      port: 3000,
    },
  ]);
});
