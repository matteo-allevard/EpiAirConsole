export interface ChangeThrottle<T> {
  /** Offer a new value: sent now if allowed, otherwise the latest one is sent at the next slot. */
  push(value: T): void;
  /** Send the pending value right away (for example when the finger is lifted). */
  flush(): void;
  /** Drop the pending value and stop the timer. */
  cancel(): void;
}

/**
 * Sends a stream of analog values (joystick, touch, sensors) at most `maxRateHz` times per second,
 * and only when the value changed (ADR 0005, §7). The last value is never lost.
 */
export function createChangeThrottle<T>(
  send: (value: T) => void,
  options: { maxRateHz: number; equals: (a: T, b: T) => boolean }
): ChangeThrottle<T> {
  const interval = 1000 / options.maxRateHz;
  let lastSent: { value: T } | null = null;
  let lastTime = -Infinity;
  let pending: { value: T } | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const sendNow = (value: T) => {
    pending = null;
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
    if (lastSent && options.equals(lastSent.value, value)) return;
    lastSent = { value };
    lastTime = Date.now();
    send(value);
  };

  return {
    push(value) {
      if (!pending && lastSent && options.equals(lastSent.value, value)) return;
      const wait = lastTime + interval - Date.now();
      if (wait <= 0) {
        sendNow(value);
        return;
      }
      pending = { value };
      if (timer === null) {
        timer = setTimeout(() => {
          timer = null;
          if (pending) sendNow(pending.value);
        }, wait);
      }
    },
    flush() {
      if (pending) sendNow(pending.value);
    },
    cancel() {
      pending = null;
      if (timer !== null) {
        clearTimeout(timer);
        timer = null;
      }
    },
  };
}
