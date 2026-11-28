import type { Room, RoomId } from "@planning-poker/domain";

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
