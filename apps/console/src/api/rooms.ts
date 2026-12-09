import type { CreateRoomResponse } from "@byoc/protocol";
import { serverBaseUrl } from "@byoc/ui";

// "" in development: the Vite dev server forwards /api to the real-time server.
const API_BASE = serverBaseUrl(import.meta.env.VITE_SERVER_URL);

export async function createRoom(): Promise<CreateRoomResponse> {
  const res = await fetch(`${API_BASE}/api/rooms`, { method: "POST" });
  if (!res.ok) throw new Error(`Failed to create room (${res.status})`);
  return res.json();
}
