/** Injected time source, so time-based rules are tested without waiting (R6). */
export interface Clock {
  now(): number;
}

export type Cancel = () => void;

export interface Scheduler {
  /** Runs `fn` every `ms` milliseconds until cancelled. */
  every(ms: number, fn: () => void): Cancel;
}

export const systemClock: Clock = {
  now: () => Date.now(),
};

export const intervalScheduler: Scheduler = {
  every(ms, fn) {
    const timer = setInterval(fn, ms);
    // The HTTP server keeps the process alive; the sweeper must not.
    timer.unref();
    return () => {
      clearInterval(timer);
    };
  },
};
