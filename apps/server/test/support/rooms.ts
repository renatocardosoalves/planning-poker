import type { RoomEvent, RoomView } from "@planning-poker/domain";
import { connectClient, emitAck, type TestClient } from "./server.js";

export interface Member {
  readonly client: TestClient;
  readonly participantId: string;
  readonly token: string;
  readonly roomId: string;
}

/** Creates a room through room:create; the creator is the facilitator. */
export async function createRoomAs(url: string, displayName: string): Promise<Member> {
  const client = await connectClient(url);
  const ack = await emitAck(client, "room:create", { displayName });
  if (!ack.ok) throw new Error(`room:create failed: ${ack.error}`);
  const me = ack.view.me;
  if (me === null) throw new Error("room:create returned no `me`");
  return { client, participantId: me.participantId, token: ack.token, roomId: ack.roomId };
}

/** Joins an existing room as a new person through room:join. */
export async function joinAs(url: string, roomId: string, displayName: string): Promise<Member> {
  const client = await connectClient(url);
  const ack = await emitAck(client, "room:join", { roomId, displayName });
  if (!ack.ok) throw new Error(`room:join failed: ${ack.error}`);
  const { token } = ack;
  const me = ack.view.me;
  if (token === undefined || me === null) throw new Error("room:join returned no identity");
  return { client, participantId: me.participantId, token, roomId };
}

export type Received =
  | { readonly kind: "state"; readonly view: RoomView }
  | { readonly kind: "event"; readonly event: RoomEvent };

/** Records, in order, every room:state and room:event a client receives. */
export function record(client: TestClient): Received[] {
  const received: Received[] = [];
  client.on("room:state", (view) => received.push({ kind: "state", view }));
  client.on("room:event", (event) => received.push({ kind: "event", event }));
  return received;
}
