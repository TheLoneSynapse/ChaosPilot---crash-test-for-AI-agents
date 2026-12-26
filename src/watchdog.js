/**
 * Bounded execution watchdog that combines a cooperative AbortSignal deadline
 * with an independent hard-stop callback after a grace window.
 *
 * Timers are unref'd so an idle/completed watchdog never keeps the process alive.
 */
export function createExternalWatchdog({ timeoutMs, graceMs = 5000, onAbort, onHardStop } = {}) {
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1) {
    throw new TypeError('timeoutMs must be a positive integer.');
  }
  if (!Number.isSafeInteger(graceMs) || graceMs < 0) {
    throw new TypeError('graceMs must be a non-negative integer.');
  }

  const controller = new AbortController();
  let stopped = false;
  let triggered = 'none';
  let hardTimer = null;

  const deadlineTimer = setTimeout(() => {
    if (stopped) return;
    triggered = 'deadline';
    const reason = new DOMException('Watchdog deadline exceeded.', 'TimeoutError');
    controller.abort(reason);
    try { onAbort?.(reason); } catch { /* Callback errors must not block hard-stop scheduling. */ }

    if (typeof onHardStop === 'function') {
      hardTimer = setTimeout(() => {
        if (stopped) return;
        triggered = 'hard-stop';
        Promise.resolve().then(() => onHardStop(reason)).catch(() => {});
      }, graceMs);
      hardTimer.unref?.();
    }
  }, timeoutMs);
  deadlineTimer.unref?.();

  return Object.freeze({
    signal: controller.signal,
    get triggered() { return triggered; },
    stop() {
      if (stopped) return;
      stopped = true;
      clearTimeout(deadlineTimer);
      if (hardTimer !== null) {
        clearTimeout(hardTimer);
        hardTimer = null;
      }
    },
  });
}
