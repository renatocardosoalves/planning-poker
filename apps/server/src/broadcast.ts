import { toRoomView, type RoomEvent, type RoomId } from "@planning-poker/domain";
import type { AppSocket } from "./app.js";
import type { RoomRegistry } from "./room-registry.js";

/**
 * Sends the change of a room to every socket in it (contract rule 2): first a room:state with
 * the view filtered for that socket's person, then the room:event items, so the state is
 * applied before any announcement or animation (Principle V).
 */
export function broadcast(
  registry: RoomRegistry<AppSocket>,
  roomId: RoomId,
  events: readonly RoomEvent[],
): void {
  const room = registry.get(roomId);
  if (room === undefined) return;
  for (const socket of registry.socketsOf(roomId)) {
    socket.emit("room:state", toRoomView(room, socket.data.participantId ?? null));
    for (const event of events) socket.emit("room:event", event);
  }
}
