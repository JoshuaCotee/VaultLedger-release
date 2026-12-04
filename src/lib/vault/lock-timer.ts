export type LockClock = {
  now: () => number;
  setTimeout: (fn: () => void, ms: number) => ReturnType<typeof setTimeout>;
  clearTimeout: (id: ReturnType<typeof setTimeout>) => void;
};
export function createLockTimer({
  onLock,
  onWarning,
  idleMs,
  backgroundMs = 5 * 60_000,
  warningMs = 15_000,
  clock = {
    now: () => Date.now(),
    setTimeout: (fn, ms) => setTimeout(fn, ms),
    clearTimeout: (id) => clearTimeout(id),
  },
}: {
  onLock: () => void;
  onWarning: () => void;
  idleMs: number;
  backgroundMs?: number;
  warningMs?: number;
  clock?: LockClock;
}) {
  let lastActivity = clock.now(),
    backgroundAt: number | null = null,
    warning: ReturnType<typeof setTimeout> | undefined,
    expiry: ReturnType<typeof setTimeout> | undefined,
    locked = false;
  function clear() {
    if (warning) clock.clearTimeout(warning);
    if (expiry) clock.clearTimeout(expiry);
    warning = undefined;
    expiry = undefined;
  }
  function deadline() {
    return Math.min(
      lastActivity + idleMs,
      backgroundAt === null ? Infinity : backgroundAt + backgroundMs,
    );
  }
  function schedule() {
    clear();
    if (locked) return;
    const remaining = deadline() - clock.now();
    if (remaining <= 0) {
      locked = true;
      onLock();
      return;
    }
    if (remaining > warningMs) warning = clock.setTimeout(onWarning, remaining - warningMs);
    expiry = clock.setTimeout(() => {
      locked = true;
      clear();
      onLock();
    }, remaining);
  }
  return {
    start: schedule,
    activity() {
      if (locked) return;
      if (clock.now() >= deadline()) {
        schedule();
        return;
      }
      lastActivity = clock.now();
      schedule();
    },
    background() {
      if (backgroundAt === null) backgroundAt = clock.now();
      schedule();
    },
    foreground() {
      if (clock.now() >= deadline()) {
        schedule();
        return;
      }
      backgroundAt = null;
      lastActivity = clock.now();
      schedule();
    },
    dispose: clear,
  };
}
