import { createServer, type Server as HttpServer } from "node:http";
import type {
  ClientToServerEvents,
  ErrorCode,
  ServerToClientEvents,
  SocketData,
} from "@planning-poker/domain";
import { Server, type Socket } from "socket.io";
import type { Clock, Scheduler } from "./clock.js";
import type { Config } from "./config.js";
import type { IdGenerator } from "./ids.js";
import type { Logger } from "./logger.js";
import { createCreationLimiter, createTokenBucket } from "./rate-limit.js";
import { broadcast } from "./broadcast.js";
import { createRoomRegistry, startSweeper, type RoomRegistry } from "./room-registry.js";
import { registerHandlers } from "./socket-handlers.js";
import { createStaticHandler } from "./static.js";

export type AppServer = Server<ClientToServerEvents, ServerToClientEvents, never, SocketData>;
export type AppSocket = Socket<ClientToServerEvents, ServerToClientEvents, never, SocketData>;

export interface AppDependencies {
  readonly clock: Clock;
  readonly scheduler: Scheduler;
  readonly ids: IdGenerator;
  readonly logger: Logger;
  readonly config: Config;
  /** Directory with the built front end (apps/web/dist). */
  readonly staticDir: string;
}

export interface App {
  readonly httpServer: HttpServer;
  readonly io: AppServer;
  readonly registry: RoomRegistry<AppSocket>;
  close(): Promise<void>;
}

/** Events accepted before the socket has joined a room (contract rule 5). */
const PRE_JOIN_EVENTS: ReadonlySet<string> = new Set(["room:create", "room:peek", "room:join"]);

/** Heartbeat that detects a silent drop within 15 s instead of the default 45 s (R3). */
const PING_INTERVAL_MS = 10_000;
const PING_TIMEOUT_MS = 5_000;

/** Answers an event's acknowledgement callback, when the client sent one. */
function rejectEvent(ack: unknown, error: ErrorCode): void {
  if (typeof ack === "function") {
    (ack as (result: { ok: false; error: ErrorCode }) => void)({ ok: false, error });
  }
}

export function createApp(deps: AppDependencies): App {
  const { clock, config, ids, logger } = deps;
  const httpServer = createServer(
    createStaticHandler({ distDir: deps.staticDir, instanceId: ids.uuid() }),
  );
  const io: AppServer = new Server(httpServer, {
    maxHttpBufferSize: config.maxPayloadBytes,
    serveClient: false,
    pingInterval: PING_INTERVAL_MS,
    pingTimeout: PING_TIMEOUT_MS,
  });
  const registry = createRoomRegistry<AppSocket>({ maxRooms: config.maxRooms });
  const creationLimiter = createCreationLimiter({
    perMinute: config.roomCreatePerMinutePerIp,
    clock,
  });

  io.on("connection", (socket) => {
    const bucket = createTokenBucket({
      ratePerSecond: config.socketEventsPerSecond,
      burst: config.socketEventBurst,
      clock,
    });

    socket.use((packet, next) => {
      const [event, ...args] = packet as [string, ...unknown[]];
      const ack = args.at(-1);
      if (!bucket.tryTake()) {
        rejectEvent(ack, "RATE_LIMITED");
        return;
      }
      if (socket.data.roomId === undefined && !PRE_JOIN_EVENTS.has(event)) {
        rejectEvent(ack, "NOT_JOINED");
        return;
      }
      next();
    });

    registerHandlers(socket, { registry, clock, ids, logger, creationLimiter });
  });

  const stopSweeper = startSweeper({
    registry,
    clock,
    scheduler: deps.scheduler,
    config,
    broadcast: (roomId, events) => {
      broadcast(registry, roomId, events);
    },
    expire: (socket) => {
      // The client clears its token and shows "sala expirada" (contract, room:expired).
      socket.emit("room:expired");
      socket.disconnect(true);
    },
    onExpired: (roomId) => {
      logger.info("room_expired", { roomId, counts: { rooms: registry.size } });
    },
  });

  return {
    httpServer,
    io,
    registry,
    close: () => {
      stopSweeper();
      return io.close();
    },
  };
}
