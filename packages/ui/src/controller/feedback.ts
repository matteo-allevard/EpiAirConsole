// The visual cue that goes with every vibration a game asks for (E7-06).

/** The cue never flashes by too fast to see, and never stays up for long. */
export const VIBRATION_CUE_MIN_MS = 150;
export const VIBRATION_CUE_MAX_MS = 1000;
/** The class that `controller.css` turns into a yellow frame around the screen. */
export const VIBRATION_CUE_CLASS = "byoc-ctrl-buzz";

/** How long the phone vibrates in a pattern: the steps at even positions (the others are pauses). */
export function vibrationLength(pattern: readonly number[]): number {
  return pattern.reduce((total, step, index) => (index % 2 === 0 ? total + step : total), 0);
}

/** How long the cue stays up for a pattern; 0 when the pattern does not vibrate (`[]` stops it). */
export function vibrationCueMs(pattern: readonly number[]): number {
  const length = vibrationLength(pattern);
  if (length <= 0) return 0;
  return Math.min(VIBRATION_CUE_MAX_MS, Math.max(VIBRATION_CUE_MIN_MS, length));
}

let cueTimer: ReturnType<typeof setTimeout> | undefined;

/**
 * Shows a yellow frame around the screen for as long as the phone vibrates. It goes with every
 * vibration: iPhones cannot vibrate from a web page, so there it is the only cue, and it also
 * reaches players who turned vibrations off. A new vibration restarts the timer.
 */
export function showVibrationCue(pattern: readonly number[], target: HTMLElement = document.body) {
  const duration = vibrationCueMs(pattern);
  if (duration === 0) return;
  target.classList.add(VIBRATION_CUE_CLASS);
  clearTimeout(cueTimer);
  cueTimer = setTimeout(() => target.classList.remove(VIBRATION_CUE_CLASS), duration);
}
