import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig, loadEnv, normalizePath, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

// The .env file lives at the root of the monorepo.
const envDir = "../..";
const gamesDir = fileURLToPath(new URL("../../games", import.meta.url));

/**
 * Development only: serves `games/<id>/...` at `/games/<id>/...`, compiled by Vite like the console.
 * The production build of the games and their catalog come with the manifest (E7-04).
 */
function serveGames(): Plugin {
  return {
    name: "byoc:serve-games",
    apply: "serve",
    configureServer(server) {
      server.middlewares.use((req, _res, next) => {
        if (req.url?.startsWith("/games/")) {
          const file = path.join(gamesDir, decodeURIComponent(req.url.slice("/games/".length)));
          // path.join resolves "..": refuse anything that would leave the games folder.
          if (file.startsWith(gamesDir + path.sep)) req.url = `/@fs/${normalizePath(file)}`;
        }
        next();
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, envDir, "");
  return {
    envDir,
    plugins: [react(), serveGames()],
    server: {
      port: Number(env.CONSOLE_PORT ?? 5173),
      strictPort: true,
      // A game runs in a sandboxed iframe without allow-same-origin, so its requests come from
      // the origin "null" (ADR 0005 §8). Allow it next to Vite's default localhost origins.
      cors: {
        origin: [/^https?:\/\/(?:(?:[^:]+\.)?localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/, "null"],
      },
    },
  };
});
