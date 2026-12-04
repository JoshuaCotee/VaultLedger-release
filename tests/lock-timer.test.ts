import test from 'node:test';
import assert from 'node:assert/strict';
import { createLockTimer, type LockClock } from '../src/lib/vault/lock-timer';
function fake() {
  let time = 0,
    id = 0;
  const jobs = new Map<number, { at: number; fn: () => void }>();
  return {
    clock: {
      now: () => time,
      setTimeout: (fn: () => void, ms: number) => {
        jobs.set(++id, { at: time + ms, fn });
        return id as unknown as ReturnType<typeof setTimeout>;
      },
      clearTimeout: (key: ReturnType<typeof setTimeout>) => {
        jobs.delete(key as unknown as number);
      },
    } satisfies LockClock,
    advance(ms: number) {
      const end = time + ms;
      for (;;) {
        const entry = [...jobs].sort((a, b) => a[1].at - b[1].at).find(([, v]) => v.at <= end);
        if (!entry) break;
        time = entry[1].at;
        jobs.delete(entry[0]);
        entry[1].fn();
      }
      time = end;
    },
    jump(ms: number) {
      time += ms;
    },
  };
}
test('background lock waits five minutes and warns fifteen seconds before expiry', () => {
  const f = fake();
  let locks = 0,
    warnings = 0;
  const timer = createLockTimer({
    idleMs: 600000,
    onLock: () => locks++,
    onWarning: () => warnings++,
    clock: f.clock,
  });
  timer.start();
  timer.background();
  f.advance(284999);
  assert.equal(locks, 0);
  assert.equal(warnings, 0);
  f.advance(1);
  assert.equal(warnings, 1);
  f.advance(15000);
  assert.equal(locks, 1);
});
test('returning early cancels background deadline but returning after suspension locks immediately', () => {
  const f = fake();
  let locked = false;
  const t = createLockTimer({
    idleMs: 600000,
    onLock: () => (locked = true),
    onWarning: () => {},
    clock: f.clock,
  });
  t.start();
  t.background();
  f.advance(120000);
  t.foreground();
  f.advance(240000);
  assert.equal(locked, false);
  t.background();
  f.jump(300001);
  t.foreground();
  assert.equal(locked, true);
});
