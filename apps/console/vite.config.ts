import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import { byocGames } from "./vite-plugins/games";

// The .env file lives at the root of the monorepo.
const envDir = "../..";
const gamesDir = fileURLToPath(new URL("../../games", import.meta.url));
// Games are built against the SDK of this repository: the catalog checks their `sdk` range.
const sdkPackage = fileURLToPath(new URL("../../packages/sdk/package.json", import.meta.url));
const sdkVersion = (JSON.parse(fs.readFileSync(sdkPackage, "utf8")) as { version: string }).version;

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, envDir, "");
  const serverTarget = `http://localhost:${env.PORT ?? 3000}`;
  return {
    envDir,
    plugins: [react(), byocGames({ gamesDir, sdkVersion })],
    server: {
      port: Number(env.CONSOLE_PORT ?? 5173),
      strictPort: true,
      // A game runs in a sandboxed iframe without allow-same-origin, so its requests come from
      // the origin "null" (ADR 0005 §8). Allow it next to Vite's default localhost origins.
      cors: {
        origin: [/^https?:\/\/(?:(?:[^:]+\.)?localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/, "null"],
      },
      // Forward API and real-time traffic to the server, so the page and the server share one
      // origin. A phone on the local network then reaches the server through this address.
      proxy: {
        "/api": { target: serverTarget },
        "/socket.io": { target: serverTarget, ws: true },
      },
    },
  };
});
