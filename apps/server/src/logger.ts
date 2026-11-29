import { createHash } from "node:crypto";
import type { RoomId } from "@planning-poker/domain";
import type { Clock } from "./clock.js";

export type LogLevel = "info" | "warn" | "error";

/**
 * Only an event name, an optional room and numeric counts can be logged. Names, votes, story
 * titles and tokens have no way in (FR-039, R16).
 */
export interface LogFields {
  readonly roomId?: RoomId;
  readonly counts?: Readonly<Record<string, number>>;
}

export interface Logger {
  info(event: string, fields?: LogFields): void;
  warn(event: string, fields?: LogFields): void;
  error(event: string, fields?: LogFields): void;
}

/**
 * The room ID is a secret (whoever has the link can join), so logs carry only the first 8 hex
 * characters of its SHA-256.
 */
export function roomRef(roomId: RoomId): string {
  return createHash("sha256").update(roomId).digest("hex").slice(0, 8);
}

export function createLogger(options: {
  readonly clock: Clock;
  readonly write?: (line: string) => void;
}): Logger {
  const write =
    options.write ??
    ((line: string) => {
      process.stdout.write(`${line}\n`);
    });

  function log(level: LogLevel, event: string, fields: LogFields = {}): void {
    // Every line has the same four fields; server-level events have no room (R16).
    const entry: Record<string, string | number | null> = {
      ts: new Date(options.clock.now()).toISOString(),
      level,
      event,
      roomRef: fields.roomId === undefined ? null : roomRef(fields.roomId),
    };
    for (const [key, value] of Object.entries(fields.counts ?? {})) {
      // Counts never overwrite the fixed fields.
      if (!(key in entry) && Number.isFinite(value)) entry[key] = value;
    }
    write(JSON.stringify(entry));
  }

  return {
    info: (event, fields) => {
      log("info", event, fields);
    },
    warn: (event, fields) => {
      log("warn", event, fields);
    },
    error: (event, fields) => {
      log("error", event, fields);
    },
  };
}
