import { sweep, type Room, type RoomEvent, type RoomId } from "@planning-poker/domain";
import type { Cancel, Clock, Scheduler } from "./clock.js";
import type { Config } from "./config.js";

/** In-memory store of the rooms of this single instance, plus the sockets of each room (R3). */
export interface RoomRegistry<TSocket> {
  get(roomId: RoomId): Room | undefined;
  /** Adds a new room; refused with SERVER_BUSY once `maxRooms` rooms exist (R15). */
  add(room: Room): { readonly ok: true } | { readonly ok: false; readonly error: "SERVER_BUSY" };
  /** Replaces the state of an existing room after an accepted command. */
  update(room: Room): void;
  delete(roomId: RoomId): void;
  readonly size: number;
  rooms(): IterableIterator<Room>;
  addSocket(roomId: RoomId, socket: TSocket): void;
  removeSocket(roomId: RoomId, socket: TSocket): void;
  socketsOf(roomId: RoomId): ReadonlySet<TSocket>;
}

const NO_SOCKETS: ReadonlySet<never> = new Set();

export function createRoomRegistry<TSocket>(options: {
  readonly maxRooms: number;
}): RoomRegistry<TSocket> {
  const rooms = new Map<RoomId, Room>();
  const sockets = new Map<RoomId, Set<TSocket>>();

  return {
    get: (roomId) => rooms.get(roomId),
    add(room) {
      if (rooms.size >= options.maxRooms) return { ok: false, error: "SERVER_BUSY" };
      rooms.set(room.id, room);
      return { ok: true };
    },
    update(room) {
      if (!rooms.has(room.id)) throw new Error("Cannot update a room that is not registered");
      rooms.set(room.id, room);
    },
    delete(roomId) {
      rooms.delete(roomId);
      sockets.delete(roomId);
    },
    get size() {
      return rooms.size;
    },
    rooms: () => rooms.values(),
    addSocket(roomId, socket) {
      const set = sockets.get(roomId) ?? new Set<TSocket>();
      set.add(socket);
      sockets.set(roomId, set);
    },
    removeSocket(roomId, socket) {
      const set = sockets.get(roomId);
      set?.delete(socket);
      if (set?.size === 0) sockets.delete(roomId);
    },
    socketsOf: (roomId) => sockets.get(roomId) ?? NO_SOCKETS,
  };
}

export interface SweeperDependencies<TSocket> {
  readonly registry: RoomRegistry<TSocket>;
  readonly clock: Clock;
  readonly scheduler: Scheduler;
  readonly config: Pick<Config, "sweepIntervalMs" | "disconnectGraceMs" | "roomIdleTtlMs">;
  /** Sends a changed room to its sockets (room:state, then room:event). */
  readonly broadcast: (roomId: RoomId, events: readonly RoomEvent[]) => void;
  /** Tells one socket of a discarded room and closes it (room:expired, then disconnect). */
  readonly expire: (socket: TSocket) => void;
  readonly onExpired?: (roomId: RoomId) => void;
}

/**
 * The single sweeper of the server (R6): every SWEEP_INTERVAL_MS it runs the pure `sweep` on each
 * room. People disconnected past the grace period leave the list (and the facilitator role moves
 * on), and rooms idle for ROOM_IDLE_TTL_MS are discarded with their sockets (FR-032, FR-040).
 */
export function startSweeper<TSocket>(deps: SweeperDependencies<TSocket>): Cancel {
  const { registry, clock, config } = deps;
  const options = { graceMs: config.disconnectGraceMs, idleTtlMs: config.roomIdleTtlMs };

  return deps.scheduler.every(config.sweepIntervalMs, () => {
    const now = clock.now();
    // A copy: expired rooms are deleted while iterating.
    for (const room of [...registry.rooms()]) {
      const result = sweep(room, now, options);
      if (result.expired) {
        const sockets = [...registry.socketsOf(room.id)];
        // Deleted first, so the disconnect handlers of these sockets find no room to update.
        registry.delete(room.id);
        for (const socket of sockets) deps.expire(socket);
        deps.onExpired?.(room.id);
        continue;
      }
      if (result.room === room) continue;
      registry.update(result.room);
      deps.broadcast(room.id, result.events);
    }
  });
}
