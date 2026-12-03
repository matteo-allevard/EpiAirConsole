const API_BASE = import.meta.env.VITE_SERVER_URL ?? "http://localhost:3000";

export interface ServerInfo {
  controllerUrl: string | null;
  lanIp: string | null;
  controllerPort: number;
}

export async function getServerInfo(): Promise<ServerInfo> {
  const res = await fetch(`${API_BASE}/api/server-info`);
  if (!res.ok) throw new Error(`Failed to fetch server info (${res.status})`);
  return res.json();
}
