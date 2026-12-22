import { describe, expect, it, vi } from "vitest";
import {
  enterFullscreen,
  isWrongOrientation,
  lockOrientation,
  requestWakeLock,
  unlockOrientation,
} from "./device";

describe("requestWakeLock", () => {
  it("returns the lock when supported", async () => {
    const sentinel = { release: vi.fn(async () => {}) };
    const nav = { wakeLock: { request: vi.fn(async () => sentinel) } };
    await expect(requestWakeLock(nav)).resolves.toBe(sentinel);
    expect(nav.wakeLock.request).toHaveBeenCalledWith("screen");
  });

  it("returns null when not supported or refused", async () => {
    await expect(requestWakeLock({})).resolves.toBeNull();
    const nav = {
      wakeLock: {
        request: async () => {
          throw new Error("NotAllowedError");
        },
      },
    };
    await expect(requestWakeLock(nav)).resolves.toBeNull();
  });
});

describe("enterFullscreen", () => {
  it("requests full screen when supported", async () => {
    const element = { requestFullscreen: vi.fn(async () => {}) };
    await expect(enterFullscreen(element, { fullscreenElement: null })).resolves.toBe(true);
    expect(element.requestFullscreen).toHaveBeenCalled();
  });

  it("does nothing when already in full screen", async () => {
    const element = { requestFullscreen: vi.fn(async () => {}) };
    const doc = { fullscreenElement: {} as Element };
    await expect(enterFullscreen(element, doc)).resolves.toBe(true);
    expect(element.requestFullscreen).not.toHaveBeenCalled();
  });

  it("returns false when not supported (iPhone) or refused", async () => {
    await expect(enterFullscreen({}, { fullscreenElement: null })).resolves.toBe(false);
    const refusing = {
      requestFullscreen: async () => {
        throw new Error("not a user gesture");
      },
    };
    await expect(enterFullscreen(refusing, { fullscreenElement: null })).resolves.toBe(false);
  });
});

describe("lockOrientation", () => {
  it("locks when supported", async () => {
    const orientation = { lock: vi.fn(async () => {}) };
    await expect(lockOrientation("landscape", orientation)).resolves.toBe(true);
    expect(orientation.lock).toHaveBeenCalledWith("landscape");
  });

  it("returns false when not supported (iOS) or refused", async () => {
    await expect(lockOrientation("portrait", {})).resolves.toBe(false);
    await expect(lockOrientation("portrait", undefined)).resolves.toBe(false);
    const refusing = {
      lock: async () => {
        throw new Error("not in full screen");
      },
    };
    await expect(lockOrientation("portrait", refusing)).resolves.toBe(false);
  });
});

describe("isWrongOrientation", () => {
  it("compares the wanted orientation with the current one", () => {
    expect(isWrongOrientation(undefined, true)).toBe(false);
    expect(isWrongOrientation("portrait", true)).toBe(false);
    expect(isWrongOrientation("portrait", false)).toBe(true);
    expect(isWrongOrientation("landscape", true)).toBe(true);
    expect(isWrongOrientation("landscape", false)).toBe(false);
  });
});

describe("unlockOrientation", () => {
  it("releases the lock when supported", () => {
    const orientation = { unlock: vi.fn() };
    unlockOrientation(orientation);
    expect(orientation.unlock).toHaveBeenCalledOnce();
  });

  it("does nothing when not supported (iOS) or when nothing was locked", () => {
    expect(() => unlockOrientation({})).not.toThrow();
    expect(() => unlockOrientation(undefined)).not.toThrow();
    const throwing = {
      unlock: () => {
        throw new Error("InvalidStateError");
      },
    };
    expect(() => unlockOrientation(throwing)).not.toThrow();
  });
});
