import type { Clock } from "./clock.js";

export interface TokenBucket {
  /** Takes one token; false means the event must be refused with RATE_LIMITED. */
  tryTake(): boolean;
}

/** Per-socket limit (R15): refills continuously at `ratePerSecond`, up to `burst` tokens. */
export function createTokenBucket(options: {
  readonly ratePerSecond: number;
  readonly burst: number;
  readonly clock: Clock;
}): TokenBucket {
  const { ratePerSecond, burst, clock } = options;
  let tokens = burst;
  let refilledAt = clock.now();

  return {
    tryTake() {
      const now = clock.now();
      tokens = Math.min(burst, tokens + ((now - refilledAt) * ratePerSecond) / 1000);
      refilledAt = now;
      if (tokens < 1) return false;
      tokens -= 1;
      return true;
    },
  };
}

export interface CreationLimiter {
  /** Records a room creation for `ip`; false means the limit for the last minute is reached. */
  tryAcquire(ip: string): boolean;
}

const WINDOW_MS = 60_000;

/** Room creation limit per IP over a sliding one-minute window (R15). */
export function createCreationLimiter(options: {
  readonly perMinute: number;
  readonly clock: Clock;
}): CreationLimiter {
  const { perMinute, clock } = options;
  const recent = new Map<string, number[]>();

  return {
    tryAcquire(ip) {
      const now = clock.now();
      const inWindow = (recent.get(ip) ?? []).filter((at) => now - at < WINDOW_MS);
      if (inWindow.length >= perMinute) {
        recent.set(ip, inWindow);
        return false;
      }
      inWindow.push(now);
      recent.set(ip, inWindow);
      return true;
    },
  };
}
