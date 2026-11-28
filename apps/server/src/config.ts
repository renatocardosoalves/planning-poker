/**
 * Limits and timings of the server (research R6 and R15). The room-level limits (30 people,
 * 50 stories) are business rules and live in the domain (MAX_PARTICIPANTS, MAX_STORIES).
 */
export interface Config {
  readonly port: number;
  /** Keeps the worst-case memory below 256 MB (R15). */
  readonly maxRooms: number;
  readonly roomCreatePerMinutePerIp: number;
  /** Token bucket per socket: sustained rate and burst. */
  readonly socketEventsPerSecond: number;
  readonly socketEventBurst: number;
  readonly maxPayloadBytes: number;
  /** FR-032: disconnected people stay in the list for 2 minutes. */
  readonly disconnectGraceMs: number;
  /** FR-040: rooms are discarded after 12 hours without activity. */
  readonly roomIdleTtlMs: number;
  readonly sweepIntervalMs: number;
}

export const DEFAULT_CONFIG: Config = {
  port: 3000,
  maxRooms: 500,
  roomCreatePerMinutePerIp: 10,
  socketEventsPerSecond: 20,
  socketEventBurst: 40,
  maxPayloadBytes: 16_384,
  disconnectGraceMs: 120_000,
  roomIdleTtlMs: 43_200_000,
  sweepIntervalMs: 1_000,
};

type Env = Readonly<Record<string, string | undefined>>;

function readPositiveInteger(env: Env, name: string, fallback: number): number {
  const raw = env[name];
  if (raw === undefined || raw === "") return fallback;
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new Error(`${name} must be a positive integer, got "${raw}"`);
  }
  return value;
}

/**
 * Reads the few settings that may come from the environment: PORT, the two timings (meant for
 * manual tests) and ROOM_CREATE_PER_MINUTE_PER_IP (raised only by the E2E suite).
 */
export function loadConfig(env: Env): Config {
  return {
    ...DEFAULT_CONFIG,
    port: readPositiveInteger(env, "PORT", DEFAULT_CONFIG.port),
    disconnectGraceMs: readPositiveInteger(
      env,
      "DISCONNECT_GRACE_MS",
      DEFAULT_CONFIG.disconnectGraceMs,
    ),
    roomIdleTtlMs: readPositiveInteger(env, "ROOM_IDLE_TTL_MS", DEFAULT_CONFIG.roomIdleTtlMs),
    roomCreatePerMinutePerIp: readPositiveInteger(
      env,
      "ROOM_CREATE_PER_MINUTE_PER_IP",
      DEFAULT_CONFIG.roomCreatePerMinutePerIp,
    ),
  };
}
