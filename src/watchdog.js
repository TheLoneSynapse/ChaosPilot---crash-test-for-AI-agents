/**
 * Race a promise against an AbortSignal.
 *
 * Ensures the caller stops waiting promptly when the signal aborts, while
 * attaching settlement handlers so late rejections cannot become unhandled.
 * This does NOT forcibly cancel the underlying promise or daemon RPC.
 */
export function raceSignal(promise, signal) {
  if (!signal) return promise;
  if (signal.aborted) {
    promise.catch?.(() => {});
    return Promise.reject(signal.reason ?? new DOMException('Operation aborted.', 'AbortError'));
  }
  return new Promise((resolve, reject) => {
    const onAbort = () => reject(signal.reason ?? new DOMException('Operation aborted.', 'AbortError'));
    signal.addEventListener('abort', onAbort, { once: true });
    promise.then(
      (value) => {
        signal.removeEventListener('abort', onAbort);
        resolve(value);
      },
      (error) => {
        signal.removeEventListener('abort', onAbort);
        reject(error);
      },
    );
  });
}

/**
 * In-process deadline timer that pairs a cooperative AbortSignal deadline with
 * a best-effort cleanup callback after a grace window.
 *
 * NOTE: This is NOT an independent OS-level watchdog or hard execution
 * supervisor. It runs inside the same Node.js event loop and cannot preempt
 * synchronous CPU-bound code or forcibly interrupt blocked kernel/daemon calls.
 * Use an external supervisor (for example, systemd RuntimeMaxSec / cgroup kill)
 * for hard process termination.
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
    const reason = new DOMException('Deadline timer exceeded.', 'TimeoutError');
    controller.abort(reason);
    try { onAbort?.(reason); } catch { /* Callback errors must not block grace-timer scheduling. */ }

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
