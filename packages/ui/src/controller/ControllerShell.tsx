import "./controller.css";
import { useEffect, type ReactNode } from "react";
import { enterFullscreen, requestWakeLock } from "./device";

interface Props {
  children: ReactNode;
  /** Go full screen at the first tap (Android, desktop; not available on iPhone). Default: true. */
  fullscreen?: boolean;
}

/**
 * Wraps the controller app so that it behaves like an app rather than a web page (E5-02):
 * the screen stays on, the first tap goes full screen, long presses open no menu, and
 * accidental double-tap zoom, text selection and pull-to-refresh are disabled.
 * Pinch-to-zoom stays available outside the controls, for players who need it (WCAG 1.4.4).
 */
export function ControllerShell({ children, fullscreen = true }: Props) {
  // Keep the screen on. The lock is dropped when the page is hidden, so take it again on return.
  useEffect(() => {
    let lock: Awaited<ReturnType<typeof requestWakeLock>> = null;
    let active = true;
    const acquire = async () => {
      if (document.visibilityState !== "visible") return;
      const next = await requestWakeLock();
      if (active) lock = next;
      else void next?.release();
    };
    void acquire();
    document.addEventListener("visibilitychange", acquire);
    return () => {
      active = false;
      document.removeEventListener("visibilitychange", acquire);
      void lock?.release();
    };
  }, []);

  // Full screen needs a user gesture: wait for the first tap that ends, then stop listening.
  useEffect(() => {
    if (!fullscreen) return;
    const onTap = async () => {
      if (await enterFullscreen()) document.removeEventListener("pointerup", onTap, true);
    };
    document.addEventListener("pointerup", onTap, true);
    return () => document.removeEventListener("pointerup", onTap, true);
  }, [fullscreen]);

  return (
    <div className="byoc-ctrl-shell" onContextMenu={(event) => event.preventDefault()}>
      {children}
    </div>
  );
}
