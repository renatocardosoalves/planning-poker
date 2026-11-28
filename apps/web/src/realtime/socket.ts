import type { ClientToServerEvents, ServerToClientEvents } from "@planning-poker/domain";
import { io, type Socket } from "socket.io-client";

export type AppSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

/** Contract rule 1: the client waits up to 5 s for each acknowledgement. */
const REQUEST_TIMEOUT_MS = 5_000;

/**
 * One connection per page, to the same origin (no CORS). Automatic reconnection stays on; the
 * 2 s backoff ceiling keeps recovery within 5 s once the network is back (SC-006).
 */
export const socket: AppSocket = io({ autoConnect: true, reconnectionDelayMax: 2_000 });

type EventName = keyof ClientToServerEvents;
export type PayloadOf<E extends EventName> = Parameters<ClientToServerEvents[E]>[0];
export type AckOf<E extends EventName> = Parameters<Parameters<ClientToServerEvents[E]>[1]>[0];

/**
 * Sends a request and resolves with its acknowledgement ({ ok: true, … } or { ok: false, error }).
 * Rejects when no acknowledgement arrives within 5 s.
 */
export function request<E extends EventName>(event: E, payload: PayloadOf<E>): Promise<AckOf<E>> {
  const withTimeout = socket.timeout(REQUEST_TIMEOUT_MS);
  // The typed overloads of emitWithAck() cannot be called with a generic event name.
  const emitWithAck = withTimeout.emitWithAck.bind(withTimeout) as unknown as (
    name: E,
    body: PayloadOf<E>,
  ) => Promise<AckOf<E>>;
  return emitWithAck(event, payload);
}
