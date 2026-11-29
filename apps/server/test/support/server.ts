import type { AddressInfo } from "node:net";
import type { ClientToServerEvents, RoomView, ServerToClientEvents } from "@planning-poker/domain";
import { io as connect, type Socket } from "socket.io-client";
import { createApp, type App } from "../../src/app.js";
import { DEFAULT_CONFIG, type Config } from "../../src/config.js";
import { cryptoIds } from "../../src/ids.js";
import { createLogger } from "../../src/logger.js";
import { ManualClock } from "./manual-clock.js";

export type TestClient = Socket<ServerToClientEvents, ClientToServerEvents>;

export interface TestServer {
  readonly url: string;
  readonly app: App;
  readonly clock: ManualClock;
  /** Every log line the server wrote, for privacy assertions (R16). */
  readonly logs: readonly string[];
  close(): Promise<void>;
}

/**
 * Starts the real app on an ephemeral port, with a ManualClock and real IDs. `staticDir` points
 * to a built front end; by default there is none and every page answers 404.
 */
export async function startTestServer(
  overrides: Partial<Config> = {},
  options: { readonly staticDir?: string } = {},
): Promise<TestServer> {
  const clock = new ManualClock();
  const logs: string[] = [];
  const app = createApp({
    clock,
    scheduler: clock,
    ids: cryptoIds,
    logger: createLogger({ clock, write: (line) => logs.push(line) }),
    config: { ...DEFAULT_CONFIG, ...overrides, port: 0 },
    staticDir: options.staticDir ?? "missing-in-tests",
  });
  await new Promise<void>((resolve) => {
    app.httpServer.listen(0, "127.0.0.1", resolve);
  });
  const { port } = app.httpServer.address() as AddressInfo;
  return {
    url: `http://127.0.0.1:${String(port)}`,
    app,
    clock,
    logs,
    close: () => app.close(),
  };
}

/** Connects a real socket.io client and waits for the connection. */
export async function connectClient(url: string): Promise<TestClient> {
  const client: TestClient = connect(url, {
    transports: ["websocket"],
    forceNew: true,
    reconnection: false,
  });
  await new Promise<void>((resolve, reject) => {
    client.once("connect", resolve);
    client.once("connect_error", reject);
  });
  return client;
}

type EventName = keyof ClientToServerEvents;
type PayloadOf<E extends EventName> = Parameters<ClientToServerEvents[E]>[0];
type AckOf<E extends EventName> = Parameters<Parameters<ClientToServerEvents[E]>[1]>[0];

/** Emits an event and resolves with its acknowledgement (contract rule 1). */
export function emitAck<E extends EventName>(
  client: TestClient,
  event: E,
  payload: PayloadOf<E>,
  timeoutMs = 2_000,
): Promise<AckOf<E>> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`No acknowledgement for "${event}" within ${String(timeoutMs)} ms`));
    }, timeoutMs);
    // The typed overloads of emit() cannot be called with a generic event name.
    const emit = client.emit.bind(client) as unknown as (
      name: E,
      body: PayloadOf<E>,
      ack: (result: AckOf<E>) => void,
    ) => void;
    emit(event, payload, (result) => {
      clearTimeout(timer);
      resolve(result);
    });
  });
}

/** Resolves with the first room:state that satisfies `predicate`. */
export function waitForState(
  client: TestClient,
  predicate: (view: RoomView) => boolean = () => true,
  timeoutMs = 2_000,
): Promise<RoomView> {
  return new Promise((resolve, reject) => {
    const onState = (view: RoomView): void => {
      if (!predicate(view)) return;
      clearTimeout(timer);
      client.off("room:state", onState);
      resolve(view);
    };
    const timer = setTimeout(() => {
      client.off("room:state", onState);
      reject(new Error(`No matching room:state within ${String(timeoutMs)} ms`));
    }, timeoutMs);
    client.on("room:state", onState);
  });
}
