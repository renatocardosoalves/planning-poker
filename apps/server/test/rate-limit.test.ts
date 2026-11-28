import { describe, expect, it } from "vitest";
import type { Clock } from "../src/clock.js";
import { createCreationLimiter, createTokenBucket } from "../src/rate-limit.js";

function fakeClock(start = 0): Clock & { advance(ms: number): void } {
  let now = start;
  return {
    now: () => now,
    advance(ms) {
      now += ms;
    },
  };
}

function takeMany(take: () => boolean, count: number): boolean[] {
  return Array.from({ length: count }, take);
}

describe("token bucket per socket (R15: 20 events/s, burst of 40)", () => {
  it("lets a burst of 40 through and refuses the 41st", () => {
    const clock = fakeClock();
    const bucket = createTokenBucket({ ratePerSecond: 20, burst: 40, clock });

    expect(takeMany(() => bucket.tryTake(), 40)).toEqual(Array<boolean>(40).fill(true));
    expect(bucket.tryTake()).toBe(false);
  });

  it("refills 20 tokens after one second", () => {
    const clock = fakeClock();
    const bucket = createTokenBucket({ ratePerSecond: 20, burst: 40, clock });
    takeMany(() => bucket.tryTake(), 40);

    clock.advance(1_000);

    expect(takeMany(() => bucket.tryTake(), 20)).toEqual(Array<boolean>(20).fill(true));
    expect(bucket.tryTake()).toBe(false);
  });

  it("never holds more than the burst", () => {
    const clock = fakeClock();
    const bucket = createTokenBucket({ ratePerSecond: 20, burst: 40, clock });

    clock.advance(60_000);

    expect(takeMany(() => bucket.tryTake(), 41).filter(Boolean)).toHaveLength(40);
  });
});

describe("room creation limit per IP (R15: 10 per minute)", () => {
  it("refuses the 11th room from the same IP within a minute", () => {
    const clock = fakeClock();
    const limiter = createCreationLimiter({ perMinute: 10, clock });

    expect(takeMany(() => limiter.tryAcquire("203.0.113.7"), 10)).toEqual(
      Array<boolean>(10).fill(true),
    );
    clock.advance(59_999);
    expect(limiter.tryAcquire("203.0.113.7")).toBe(false);
  });

  it("counts each IP separately", () => {
    const clock = fakeClock();
    const limiter = createCreationLimiter({ perMinute: 10, clock });
    takeMany(() => limiter.tryAcquire("203.0.113.7"), 10);

    expect(limiter.tryAcquire("198.51.100.4")).toBe(true);
  });

  it("allows creating again once the minute has passed", () => {
    const clock = fakeClock();
    const limiter = createCreationLimiter({ perMinute: 10, clock });
    takeMany(() => limiter.tryAcquire("203.0.113.7"), 10);

    clock.advance(60_000);

    expect(limiter.tryAcquire("203.0.113.7")).toBe(true);
  });
});
