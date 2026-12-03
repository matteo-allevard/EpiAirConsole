import { createServer } from "node:http";
import { config } from "dotenv";
import { resolve } from "node:path";

config({ path: resolve(process.cwd(), "../../.env") });

import express from "express";
import cors from "cors";
import { Server } from "socket.io";
import { roomsRouter } from "./http/rooms";
import { RoomManager } from "./rooms/manager";
import { registerHandlers } from "./io/handlers";
import { networkInterfaces } from "node:os";

const PORT = Number(process.env.PORT ?? 3000);
const ORIGINS = (process.env.CORS_ORIGINS ?? "")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

if (ORIGINS.length === 0) {
  console.warn(
    "[server] CORS_ORIGINS is empty. Cross-origin requests will be blocked. " +
      "Add CORS_ORIGINS=http://localhost:5173,http://localhost:5174 to .env"
  );
}

const roomManager = new RoomManager();
const app = express();
app.use(cors({ origin: ORIGINS.length > 0 ? ORIGINS : false }));
app.use(express.json());

app.use("/api/rooms", roomsRouter(roomManager));

app.get("/api/health", (_req, res) => {
  res.json({ status: "ok", rooms: roomManager.size() });
});

const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: { origin: ORIGINS.length > 0 ? ORIGINS : false },
});
registerHandlers(io, roomManager);

function getLanIp(): string | null {
  const nets = networkInterfaces();
  const candidates: string[] = [];
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] ?? []) {
      if (net.family === "IPv4" && !net.internal) {
        candidates.push(net.address);
      }
    }
  }
  const privateIp = candidates.find(
    (ip) =>
      ip.startsWith("192.168.") || ip.startsWith("10.") || /^172\.(1[6-9]|2[0-9]|3[01])\./.test(ip)
  );
  return privateIp ?? candidates[0] ?? null;
}

app.get("/api/server-info", (_req, res) => {
  res.json({
    controllerUrl: process.env.PUBLIC_CONTROLLER_URL ?? null,
    lanIp: getLanIp(),
    controllerPort: Number(process.env.CONTROLLER_PORT ?? 5174),
  });
});

httpServer.listen(PORT, () => {
  console.log(`BYOC server listening on http://localhost:${PORT}`);
  console.log(`CORS allowed origins: ${ORIGINS.length ? ORIGINS.join(", ") : "(none)"}`);
});
