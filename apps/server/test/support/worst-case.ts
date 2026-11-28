/**
 * The largest room the limits allow (research R15): 30 people and 50 stories, each with a
 * 200-character title, a 2,000-character description and a 2,000-character https link, with the
 * current round revealed and all 30 votes in it. It produces the biggest room:state possible.
 */
import { MAX_PARTICIPANTS, MAX_STORIES, type RoomView } from "@planning-poker/domain";
import { createRoomAs, joinAs, type Member } from "./rooms.js";
import { emitAck, waitForState, type TestServer } from "./server.js";

/** Keeps every socket within its 20 events/s limit while the ManualClock drives time. */
const ACTION_PACE_MS = 50;

export interface WorstCaseRoom {
  readonly members: readonly Member[];
  readonly facilitator: Member;
  /** The revealed room:state as received by a participant. */
  readonly view: RoomView;
  /** Size of that room:state, in bytes of JSON (UTF-8). */
  readonly snapshotBytes: number;
}

function fixedLength(prefix: string, length: number): string {
  return prefix + "x".repeat(length - prefix.length);
}

export function worstCaseStory(index: number) {
  const label = String(index).padStart(2, "0");
  return {
    title: fixedLength(`História ${label} `, 200),
    description: fixedLength(`Descrição ${label} `, 2000),
    link: fixedLength(`https://exemplo.com/historias/${label}/`, 2000),
  };
}

export async function seedWorstCaseRoom(server: TestServer): Promise<WorstCaseRoom> {
  const facilitator = await createRoomAs(server.url, "Ana");
  const members: Member[] = [facilitator];
  for (let i = 2; i <= MAX_PARTICIPANTS; i++) {
    server.clock.advance(ACTION_PACE_MS);
    members.push(await joinAs(server.url, facilitator.roomId, `Pessoa ${String(i)}`));
  }

  for (let i = 1; i <= MAX_STORIES; i++) {
    server.clock.advance(ACTION_PACE_MS);
    const ack = await emitAck(facilitator.client, "story:add", worstCaseStory(i));
    if (!ack.ok) throw new Error(`story:add failed: ${ack.error}`);
  }

  for (const member of members) {
    server.clock.advance(ACTION_PACE_MS);
    const ack = await emitAck(member.client, "vote:cast", { card: 5 });
    if (!ack.ok) throw new Error(`vote:cast failed: ${ack.error}`);
  }

  const observer = members[1];
  if (observer === undefined) throw new Error("missing observer");
  const revealed = waitForState(observer.client, (view) => view.round?.status === "revealed");
  server.clock.advance(ACTION_PACE_MS);
  const ack = await emitAck(facilitator.client, "round:reveal", {});
  if (!ack.ok) throw new Error(`round:reveal failed: ${ack.error}`);
  const view = await revealed;

  return {
    members,
    facilitator,
    view,
    snapshotBytes: Buffer.byteLength(JSON.stringify(view), "utf8"),
  };
}
