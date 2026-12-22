// Browser features that make the controller feel like an app (E5-02).
// Each helper checks support first and never throws: a missing feature is not an error,
// it only means a fallback (for example a "rotate your phone" hint) is shown instead.

export type Orientation = "portrait" | "landscape";

interface WakeLockSentinelLike {
  release(): Promise<void>;
}
interface WakeLockNavigator {
  wakeLock?: { request(type: "screen"): Promise<WakeLockSentinelLike> };
}

/** Keeps the screen on. Returns the lock to release, or null when not supported or refused. */
export async function requestWakeLock(
  nav: WakeLockNavigator = navigator as unknown as WakeLockNavigator
): Promise<WakeLockSentinelLike | null> {
  if (!nav.wakeLock) return null;
  try {
    return await nav.wakeLock.request("screen");
  } catch {
    return null; // refused, for example when the page is hidden or the battery saver is on
  }
}

interface FullscreenDocument {
  fullscreenElement: Element | null;
}
interface FullscreenElement {
  requestFullscreen?: (options?: FullscreenOptions) => Promise<void>;
}

/**
 * Goes full screen. Must be called from a user gesture (a tap).
 * iPhone Safari has no full screen API for pages: there it returns false, and adding the page
 * to the home screen is the way to hide the browser bars (see the web app manifest).
 */
export async function enterFullscreen(
  element: FullscreenElement = document.documentElement as FullscreenElement,
  doc: FullscreenDocument = document
): Promise<boolean> {
  if (doc.fullscreenElement) return true;
  if (typeof element.requestFullscreen !== "function") return false;
  try {
    await element.requestFullscreen({ navigationUI: "hide" });
    return true;
  } catch {
    return false;
  }
}

interface LockableOrientation {
  lock?: (orientation: Orientation) => Promise<void>;
  unlock?: () => void;
}

/**
 * Locks the screen orientation. Works on Android Chrome once in full screen; not supported on iOS.
 * Returns false when the lock is not possible, so the caller can show a rotate hint.
 */
export async function lockOrientation(
  orientation: Orientation,
  screenOrientation: LockableOrientation | undefined = (
    globalThis as { screen?: { orientation?: LockableOrientation } }
  ).screen?.orientation
): Promise<boolean> {
  if (!screenOrientation || typeof screenOrientation.lock !== "function") return false;
  try {
    await screenOrientation.lock(orientation);
    return true;
  } catch {
    return false;
  }
}

/** True when the phone is held the wrong way for the layout. */
export function isWrongOrientation(wanted: Orientation | undefined, isPortrait: boolean): boolean {
  if (!wanted) return false;
  return wanted === "portrait" ? !isPortrait : isPortrait;
}

/**
 * Releases the orientation lock, so the phone turns freely again: when the next layout asks for
 * no orientation, or when the controller leaves the screen. Does nothing where locking is not
 * supported (iOS).
 */
export function unlockOrientation(
  screenOrientation: LockableOrientation | undefined = (
    globalThis as { screen?: { orientation?: LockableOrientation } }
  ).screen?.orientation
): void {
  if (!screenOrientation || typeof screenOrientation.unlock !== "function") return;
  try {
    screenOrientation.unlock();
  } catch {
    // Nothing was locked: nothing to release.
  }
}
