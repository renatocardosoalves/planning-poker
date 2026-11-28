/**
 * Socket event handlers: check the payload shape, run the domain rule, answer the ack, then
 * broadcast the new state (contracts/socket-events.md, rules 1 and 2).
 */
import {
  applyCommand,
  type Card,
  connect,
  createRoom,
  disconnect,
  getStoryDetails,
  join,
  MAX_PARTICIPANTS,
  toRoomView,
  validateDisplayName,
  type Command,
  type DomainResult,
  type ErrorCode,
  type NumericCard,
  type PeekStatus,
  type Room,
  type StoryInput,
} from "@planning-poker/domain";
import type { AppSocket } from "./app.js";
import { broadcast } from "./broadcast.js";
import type { Clock } from "./clock.js";
import type { IdGenerator } from "./ids.js";
import type { Logger } from "./logger.js";
import type { CreationLimiter } from "./rate-limit.js";
import type { RoomRegistry } from "./room-registry.js";

export interface HandlerContext {
  readonly registry: RoomRegistry<AppSocket>;
  readonly clock: Clock;
  readonly ids: IdGenerator;
  readonly logger: Logger;
  readonly creationLimiter: CreationLimiter;
}

type AckFn = (result: object) => void;

// ───────────────────────── Payload shape checks (R9) ─────────────────────────

type Payload = Readonly<Record<string, unknown>>;

function isPayload(value: unknown): value is Payload {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isOptionalString(value: unknown): value is string | undefined {
  return value === undefined || typeof value === "string";
}

function isNullableString(value: unknown): value is string | null | undefined {
  return value === null || isOptionalString(value);
}

function readStoryInput(payload: Payload): StoryInput | undefined {
  const { title, description, link } = payload;
  if (typeof title !== "string" || !isNullableString(description) || !isNullableString(link)) {
    return undefined;
  }
  return { title, description: description ?? null, link: link ?? null };
}

// ───────────────────────── Helpers ─────────────────────────

function fail(ack: AckFn, error: ErrorCode): void {
  ack({ ok: false, error });
}

/** Wraps a handler so that a missing acknowledgement callback drops the event (rule 1). */
function withAck(
  handler: (payload: unknown, ack: AckFn) => void,
): (payload: unknown, ack: unknown) => void {
  return (payload, ack) => {
    if (typeof ack !== "function") return;
    handler(payload, ack as AckFn);
  };
}

function peekStatus(room: Room | undefined): PeekStatus {
  if (room === undefined) return "not_found";
  if (room.session === "ended") return "ended";
  return room.participants.length >= MAX_PARTICIPANTS ? "full" : "open";
}

export function registerHandlers(socket: AppSocket, ctx: HandlerContext): void {
  const { registry, clock, ids, logger } = ctx;

  /**
   * Each socket belongs to at most one room: joining another one leaves the previous. A
   * read-only visitor has no participant id, but is attached to hear about the room expiring.
   */
  function attach(room: Room, participantId: string | undefined): void {
    detach();
    socket.data.roomId = room.id;
    if (participantId !== undefined) socket.data.participantId = participantId;
    registry.addSocket(room.id, socket);
    void socket.join(`room:${room.id}`);
  }

  function detach(): void {
    const { roomId, participantId } = socket.data;
    if (roomId === undefined) return;
    registry.removeSocket(roomId, socket);
    void socket.leave(`room:${roomId}`);
    delete socket.data.roomId;
    delete socket.data.participantId;

    const room = registry.get(roomId);
    if (room === undefined || participantId === undefined) return;
    const result = disconnect(room, participantId, clock.now());
    if (result.ok && result.room !== room) {
      registry.update(result.room);
      broadcast(registry, roomId, result.events);
    }
  }

  /**
   * R6: in an ended session, only visitors' access counts as activity, so the summary stays
   * available while people keep opening it. Nothing visible changes, so the version stays.
   */
  function touch(room: Room): Room {
    const touched: Room = { ...room, lastActivityAt: clock.now() };
    registry.update(touched);
    return touched;
  }

  /** Stores an accepted change and sends it to the room. */
  function publish(result: Extract<DomainResult, { ok: true }>): void {
    registry.update(result.room);
    broadcast(registry, result.room.id, result.events);
  }

  function runCommand(command: Command, ack: AckFn, extra: object = {}): void {
    const { roomId, participantId } = socket.data;
    const room = roomId === undefined ? undefined : registry.get(roomId);
    if (room === undefined || participantId === undefined) {
      fail(ack, "NOT_JOINED");
      return;
    }
    const result = applyCommand(room, participantId, command, clock.now());
    if (!result.ok) {
      fail(ack, result.error);
      return;
    }
    ack({ ok: true, ...extra });
    publish(result);
    logger.info("command_accepted", {
      roomId: room.id,
      counts: { participants: result.room.participants.length },
    });
  }

  // FR-001, FR-002: create a room and become its facilitator.
  socket.on(
    "room:create",
    withAck((payload, ack) => {
      if (!isPayload(payload) || typeof payload["displayName"] !== "string") {
        fail(ack, "INVALID_PAYLOAD");
        return;
      }
      const name = validateDisplayName(payload["displayName"]);
      if (!name.ok) {
        fail(ack, name.error);
        return;
      }
      if (!ctx.creationLimiter.tryAcquire(socket.handshake.address)) {
        fail(ack, "RATE_LIMITED");
        return;
      }

      const participantId = ids.uuid();
      const token = ids.token();
      const created = createRoom({
        roomId: ids.roomId(),
        participantId,
        token,
        displayName: name.value,
        now: clock.now(),
      });
      if (!created.ok) {
        fail(ack, created.error);
        return;
      }
      const added = registry.add(created.room);
      if (!added.ok) {
        fail(ack, added.error);
        return;
      }

      attach(created.room, participantId);
      ack({
        ok: true,
        roomId: created.room.id,
        token,
        view: toRoomView(created.room, participantId),
      });
      logger.info("room_created", { roomId: created.room.id, counts: { rooms: registry.size } });
    }),
  );

  // Edge cases: tell invalid, expired, full and ended rooms apart before asking for a name.
  socket.on(
    "room:peek",
    withAck((payload, ack) => {
      if (!isPayload(payload) || typeof payload["roomId"] !== "string") {
        fail(ack, "INVALID_PAYLOAD");
        return;
      }
      const room = registry.get(payload["roomId"]);
      if (room?.session === "ended") touch(room);
      ack({ ok: true, status: peekStatus(room) });
    }),
  );

  // FR-003, FR-030, FR-031: enter with a name, or come back with the token on every (re)connect.
  socket.on(
    "room:join",
    withAck((payload, ack) => {
      if (
        !isPayload(payload) ||
        typeof payload["roomId"] !== "string" ||
        !isOptionalString(payload["token"]) ||
        !isOptionalString(payload["displayName"])
      ) {
        fail(ack, "INVALID_PAYLOAD");
        return;
      }
      const { roomId, token, displayName } = payload as {
        roomId: string;
        token?: string;
        displayName?: string;
      };
      const room = registry.get(roomId);
      if (room === undefined) {
        fail(ack, "ROOM_NOT_FOUND");
        return;
      }

      // FR-028a: an ended session is read-only for everyone; nobody joins, no token is given.
      if (room.session === "ended") {
        const touched = touch(room);
        attach(touched, undefined);
        ack({ ok: true, view: toRoomView(touched, null) });
        return;
      }

      // Someone still in the list (connected in another tab or within the grace period).
      const known =
        token === undefined ? undefined : room.participants.find((p) => p.token === token);
      if (known !== undefined && socket.data.participantId === known.id) {
        // This socket already is this person (e.g. the creator's page joining after create).
        ack({ ok: true, token: known.token, view: toRoomView(room, known.id) });
        return;
      }
      if (known !== undefined) {
        const result = connect(room, known.id, clock.now());
        if (!result.ok) {
          fail(ack, result.error);
          return;
        }
        registry.update(result.room);
        attach(result.room, known.id);
        ack({ ok: true, token: known.token, view: toRoomView(result.room, known.id) });
        if (result.room.version !== room.version) broadcast(registry, roomId, result.events);
        return;
      }

      if (displayName === undefined) {
        fail(ack, "NAME_REQUIRED");
        return;
      }
      const participantId = ids.uuid();
      const newToken = ids.token();
      const result = join(room, {
        participantId,
        token: newToken,
        displayName,
        now: clock.now(),
      });
      if (!result.ok) {
        fail(ack, result.error);
        return;
      }
      registry.update(result.room);
      attach(result.room, participantId);
      ack({ ok: true, token: newToken, view: toRoomView(result.room, participantId) });
      broadcast(registry, roomId, result.events);
      logger.info("participant_joined", {
        roomId,
        counts: { participants: result.room.participants.length },
      });
    }),
  );

  // FR-008, FR-009: the facilitator registers a story.
  socket.on(
    "story:add",
    withAck((payload, ack) => {
      const input = isPayload(payload) ? readStoryInput(payload) : undefined;
      if (input === undefined) {
        fail(ack, "INVALID_PAYLOAD");
        return;
      }
      const storyId = ids.uuid();
      runCommand({ type: "story:add", storyId, input }, ack, { storyId });
    }),
  );

  // FR-011, FR-012: pick, change or withdraw a card. The card itself is checked by the domain.
  socket.on(
    "vote:cast",
    withAck((payload, ack) => {
      if (!isPayload(payload) || !("card" in payload)) {
        fail(ack, "INVALID_PAYLOAD");
        return;
      }
      // Unchecked on purpose: the domain refuses anything outside the deck with INVALID_CARD.
      runCommand({ type: "vote:cast", card: payload["card"] as Card }, ack);
    }),
  );

  socket.on(
    "vote:retract",
    withAck((payload, ack) => {
      if (!isPayload(payload)) {
        fail(ack, "INVALID_PAYLOAD");
        return;
      }
      runCommand({ type: "vote:retract" }, ack);
    }),
  );

  // FR-014, FR-015, FR-017: the facilitator reveals; everyone gets the same result.
  socket.on(
    "round:reveal",
    withAck((payload, ack) => {
      if (!isPayload(payload)) {
        fail(ack, "INVALID_PAYLOAD");
        return;
      }
      runCommand({ type: "round:reveal" }, ack);
    }),
  );

  /** Commands whose payload is empty: only the object shape is checked. */
  for (const type of ["round:reset", "story:skip", "session:end"] as const) {
    socket.on(
      type,
      withAck((payload, ack) => {
        if (!isPayload(payload)) {
          fail(ack, "INVALID_PAYLOAD");
          return;
        }
        runCommand({ type }, ack);
      }),
    );
  }

  // FR-023: the facilitator records a numeric card. The value itself is checked by the domain.
  socket.on(
    "story:finalize",
    withAck((payload, ack) => {
      if (!isPayload(payload) || !("estimate" in payload)) {
        fail(ack, "INVALID_PAYLOAD");
        return;
      }
      // Unchecked on purpose: the domain refuses anything but a numeric card (INVALID_ESTIMATE).
      runCommand({ type: "story:finalize", estimate: payload["estimate"] as NumericCard }, ack);
    }),
  );

  // FR-009: the facilitator edits a pending or current story.
  socket.on(
    "story:update",
    withAck((payload, ack) => {
      const input = isPayload(payload) ? readStoryInput(payload) : undefined;
      const storyId = isPayload(payload) ? payload["storyId"] : undefined;
      if (input === undefined || typeof storyId !== "string") {
        fail(ack, "INVALID_PAYLOAD");
        return;
      }
      runCommand({ type: "story:update", storyId, input }, ack);
    }),
  );

  // FR-009: the facilitator removes a pending story.
  socket.on(
    "story:remove",
    withAck((payload, ack) => {
      if (!isPayload(payload) || typeof payload["storyId"] !== "string") {
        fail(ack, "INVALID_PAYLOAD");
        return;
      }
      runCommand({ type: "story:remove", storyId: payload["storyId"] }, ack);
    }),
  );

  // Read-only query: the facilitator fetches a story's details. No state change, no broadcast.
  socket.on(
    "story:get",
    withAck((payload, ack) => {
      if (!isPayload(payload) || typeof payload["storyId"] !== "string") {
        fail(ack, "INVALID_PAYLOAD");
        return;
      }
      const { roomId, participantId } = socket.data;
      const room = roomId === undefined ? undefined : registry.get(roomId);
      if (room === undefined || participantId === undefined) {
        fail(ack, "NOT_JOINED");
        return;
      }
      const result = getStoryDetails(room, participantId, payload["storyId"]);
      if (!result.ok) {
        fail(ack, result.error);
        return;
      }
      ack({ ok: true, story: result.story });
    }),
  );

  // The last socket of a person closing marks them as disconnected (FR-032).
  socket.on("disconnect", detach);
}
