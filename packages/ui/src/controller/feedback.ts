// What a phone does when the game asks it to vibrate (E7-06).

/** What the phone can do; the browser one comes from `browserFeedbackDevice()`. */
export interface FeedbackDevice {
  /** `navigator.vibrate`, when the browser has it (not on iPhone). */
  vibrate?: (pattern: number[]) => boolean;
  /** Shows the visual cue for this many milliseconds. */
  flash: (durationMs: number) => void;
}

const MIN_FLASH_MS = 150;
const MAX_FLASH_MS = 1000;

/** How long the phone vibrates in a pattern: the steps at even positions (the others are pauses). */
export function vibrationLength(pattern: readonly number[]): number {
  return pattern.reduce((total, step, index) => (index % 2 === 0 ? total + step : total), 0);
}

/**
 * Vibrates when the phone can, and always flashes the edge of the screen too: an iPhone cannot
 * vibrate from a web page, and a player may have turned vibrations off. Returns whether the
 * phone vibrated.
 */
export function playFeedback(feedback: { vibrate: number[] }, device: FeedbackDevice): boolean {
  const length = vibrationLength(feedback.vibrate);
  device.flash(Math.min(MAX_FLASH_MS, Math.max(MIN_FLASH_MS, length)));
  if (!device.vibrate || length === 0) return false;
  try {
    return device.vibrate(feedback.vibrate);
  } catch {
    return false;
  }
}

const FLASH_CLASS = "byoc-ctrl-buzz";
let flashTimer: ReturnType<typeof setTimeout> | undefined;

/** The real phone: `navigator.vibrate` and a flash of the screen edge (see controller.css). */
export function browserFeedbackDevice(): FeedbackDevice {
  return {
    vibrate:
      typeof navigator !== "undefined" && typeof navigator.vibrate === "function"
        ? (pattern) => navigator.vibrate(pattern)
        : undefined,
    flash: (durationMs) => {
      document.body.classList.add(FLASH_CLASS);
      // A new flash restarts the timer, so it never ends early.
      clearTimeout(flashTimer);
      flashTimer = setTimeout(() => document.body.classList.remove(FLASH_CLASS), durationMs);
    },
  };
}
