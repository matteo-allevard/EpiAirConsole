import { io, type Socket } from "socket.io-client";
import { EVENTS, type PlayerInputPayload, type PlayerJoinResponse } from "@byoc/protocol";

const SERVER_URL = import.meta.env.VITE_SERVER_URL ?? "http://localhost:3000";

let socket: Socket | null = null;

export function connectPlayer(): Socket {
  if (socket) return socket;
  socket = io(SERVER_URL, { transports: ["websocket"] });
  return socket;
}

export function joinRoom(
  code: string,
  pseudo: string,
  avatar: string
): Promise<PlayerJoinResponse> {
  return new Promise((resolve) => {
    const s = connectPlayer();
    s.emit(EVENTS.PLAYER_JOIN, { code, pseudo, avatar }, (res: PlayerJoinResponse) => resolve(res));
  });
}

/** Sends one action. The server checks it against this player's layout. */
export function sendInput(component: string, value: unknown): void {
  const payload: PlayerInputPayload = { component, value };
  connectPlayer().emit(EVENTS.PLAYER_INPUT, payload);
}
