import { useEffect, useState } from "react";
import { getServerInfo, type ServerInfo } from "./server-info";

const isLocal = (url: string) => url.includes("localhost") || url.includes("127.0.0.1");

/**
 * Picks the controller's base URL.
 * - `lan` (QR code): a phone must reach it, so prefer the computer's local network address.
 * - `local` (simulated controllers): they run on this computer, so the console's own host works.
 */
export function resolveControllerBase(
  info: ServerInfo,
  mode: "lan" | "local",
  location: { protocol: string; hostname: string } = window.location
): string {
  if (info.controllerUrl) return info.controllerUrl;
  if (mode === "lan" && info.lanIp) return `http://${info.lanIp}:${info.controllerPort}`;
  return `${location.protocol}//${location.hostname}:${info.controllerPort}`;
}

/** Base URL of the controller app, or "" while it is being resolved. */
export function useControllerBase(mode: "lan" | "local"): string {
  const [base, setBase] = useState("");

  useEffect(() => {
    const envUrl = import.meta.env.VITE_CONTROLLER_URL;
    // A real (deployed) URL wins; a localhost one is only right for the simulator.
    if (envUrl && (!isLocal(envUrl) || mode === "local")) {
      setBase(envUrl);
      return;
    }
    getServerInfo()
      .then((info) => setBase(resolveControllerBase(info, mode)))
      .catch(() => setBase(envUrl ?? "http://localhost:5174"));
  }, [mode]);

  return base;
}
