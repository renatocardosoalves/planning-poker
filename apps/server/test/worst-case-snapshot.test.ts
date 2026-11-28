import { MAX_PARTICIPANTS, MAX_STORIES } from "@planning-poker/domain";
import { afterAll, beforeAll, expect, it } from "vitest";
import { startTestServer, type TestServer } from "./support/server.js";
import { seedWorstCaseRoom, worstCaseStory, type WorstCaseRoom } from "./support/worst-case.js";

let server: TestServer;
let room: WorstCaseRoom;

beforeAll(async () => {
  server = await startTestServer();
  room = await seedWorstCaseRoom(server);
}, 60_000);

afterAll(async () => {
  for (const member of room.members) member.client.close();
  await server.close();
});

it("builds the largest room the limits allow", () => {
  expect(room.view.participants).toHaveLength(MAX_PARTICIPANTS);
  expect(room.view.stories).toHaveLength(MAX_STORIES);
  expect(room.view.round?.status).toBe("revealed");
  if (room.view.round?.status === "revealed") {
    expect(room.view.round.votes).toHaveLength(MAX_PARTICIPANTS);
  }
});

it("keeps descriptions and links out of the story list (R2, R15)", () => {
  for (const story of room.view.stories) {
    expect(Object.keys(story).sort()).toEqual(["finalEstimate", "id", "status", "title"]);
  }
  const first = worstCaseStory(1);
  expect(room.view.currentStory).toEqual({
    id: room.view.stories[0]?.id,
    title: first.title,
    description: first.description,
    link: first.link,
  });
  // Only the current story's description and link are in the snapshot.
  const json = JSON.stringify(room.view);
  expect(json).not.toContain(worstCaseStory(2).description);
  expect(json).not.toContain(worstCaseStory(MAX_STORIES).link);
});

it("stays around 40 KB, the worst-case estimate of research R15", () => {
  console.log(`[snapshot] worst case: ${(room.snapshotBytes / 1024).toFixed(1)} KB`);
  // R15 estimates ~40 KB; the bound leaves room for small changes without hiding a regression
  // back to full stories in the list (~240 KB).
  expect(room.snapshotBytes).toBeLessThan(48 * 1024);
});
