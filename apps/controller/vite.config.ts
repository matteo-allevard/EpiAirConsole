import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

// The .env file lives at the root of the monorepo.
const envDir = "../..";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, envDir, "");
  const serverTarget = `http://localhost:${env.PORT ?? 3000}`;
  return {
    envDir,
    plugins: [react()],
    server: {
      port: Number(env.CONTROLLER_PORT ?? 5174),
      strictPort: true,
      // Forward API and real-time traffic to the server, so the page and the server share one
      // origin. A phone on the local network then reaches the server through this address.
      proxy: {
        "/api": { target: serverTarget },
        "/socket.io": { target: serverTarget, ws: true },
      },
    },
  };
});
