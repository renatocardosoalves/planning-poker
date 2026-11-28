import type { Cancel, Clock, Scheduler } from "../../src/clock.js";

interface Job {
  readonly intervalMs: number;
  readonly fn: () => void;
  nextAt: number;
  cancelled: boolean;
}

/** Clock and scheduler driven by the test: `advance(ms)` runs due jobs synchronously, in order. */
export class ManualClock implements Clock, Scheduler {
  private current: number;
  private readonly jobs: Job[] = [];

  constructor(start = 1_700_000_000_000) {
    this.current = start;
  }

  now(): number {
    return this.current;
  }

  every(ms: number, fn: () => void): Cancel {
    const job: Job = { intervalMs: ms, fn, nextAt: this.current + ms, cancelled: false };
    this.jobs.push(job);
    return () => {
      job.cancelled = true;
    };
  }

  advance(ms: number): void {
    const target = this.current + ms;
    for (;;) {
      const due = this.jobs
        .filter((job) => !job.cancelled && job.nextAt <= target)
        .sort((a, b) => a.nextAt - b.nextAt)[0];
      if (due === undefined) break;
      this.current = due.nextAt;
      due.nextAt += due.intervalMs;
      due.fn();
    }
    this.current = target;
  }
}
