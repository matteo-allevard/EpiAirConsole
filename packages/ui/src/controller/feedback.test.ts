import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  VIBRATION_CUE_CLASS,
  VIBRATION_CUE_MAX_MS,
  VIBRATION_CUE_MIN_MS,
  showVibrationCue,
  vibrationCueMs,
  vibrationLength,
} from "./feedback";

describe("vibrationLength", () => {
  it("adds the vibrations and leaves out the pauses", () => {
    expect(vibrationLength([80, 40, 80])).toBe(160);
    expect(vibrationLength([200])).toBe(200);
    expect(vibrationLength([])).toBe(0);
  });
});

describe("vibrationCueMs", () => {
  it("lasts as long as the vibration, within bounds", () => {
    expect(vibrationCueMs([300])).toBe(300);
    expect(vibrationCueMs([20])).toBe(VIBRATION_CUE_MIN_MS);
    expect(vibrationCueMs([4000])).toBe(VIBRATION_CUE_MAX_MS);
  });

  it("shows nothing for a pattern that does not vibrate", () => {
    expect(vibrationCueMs([])).toBe(0);
    expect(vibrationCueMs([0, 500])).toBe(0);
  });
});

describe("showVibrationCue", () => {
  // A stand-in for document.body: the tests run without a DOM.
  function fakeElement() {
    const classes = new Set<string>();
    return {
      classes,
      element: {
        classList: {
          add: (name: string) => classes.add(name),
          remove: (name: string) => classes.delete(name),
        },
      } as unknown as HTMLElement,
    };
  }

  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("shows the frame while the phone vibrates, then hides it", () => {
    const { classes, element } = fakeElement();
    showVibrationCue([300], element);
    expect(classes.has(VIBRATION_CUE_CLASS)).toBe(true);
    vi.advanceTimersByTime(299);
    expect(classes.has(VIBRATION_CUE_CLASS)).toBe(true);
    vi.advanceTimersByTime(1);
    expect(classes.has(VIBRATION_CUE_CLASS)).toBe(false);
  });

  it("restarts the timer when a new vibration comes, so the frame never ends early", () => {
    const { classes, element } = fakeElement();
    showVibrationCue([300], element);
    vi.advanceTimersByTime(200);
    showVibrationCue([300], element);
    vi.advanceTimersByTime(200);
    expect(classes.has(VIBRATION_CUE_CLASS)).toBe(true);
    vi.advanceTimersByTime(100);
    expect(classes.has(VIBRATION_CUE_CLASS)).toBe(false);
  });

  it("does nothing for a pattern that stops the vibration", () => {
    const { classes, element } = fakeElement();
    showVibrationCue([], element);
    expect(classes.size).toBe(0);
  });
});
