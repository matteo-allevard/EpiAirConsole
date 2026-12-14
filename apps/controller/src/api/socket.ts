import { io, type Socket } from "socket.io-client";
import {
  EVENTS,
  type ControllerInputValue,
  type PlayerInputPayload,
  type PlayerJoinResponse,
} from "@byoc/protocol";
import { serverBaseUrl } from "@byoc/ui";

// "" in development: the Vite dev server forwards /socket.io to the real-time server, so a phone
// on the local network reaches it through the page's own address.
const SERVER_URL = serverBaseUrl(import.meta.env.VITE_SERVER_URL);

/** How long to wait for the server before telling the player it cannot be reached. */
const JOIN_TIMEOUT_MS = 8000;

let socket: Socket | null = null;

export function connectPlayer(): Socket {
  if (socket) return socket;
  const options = { transports: ["websocket"] };
  socket = SERVER_URL ? io(SERVER_URL, options) : io(options);
  return socket;
}

export function joinRoom(
  code: string,
  pseudo: string,
  avatar: string
): Promise<PlayerJoinResponse> {
  return new Promise((resolve) => {
    const s = connectPlayer();
    s.timeout(JOIN_TIMEOUT_MS).emit(
      EVENTS.PLAYER_JOIN,
      { code, pseudo, avatar },
      (err: Error | null, res: PlayerJoinResponse) => {
        if (err) {
          resolve({
            ok: false,
            error:
              "Cannot reach the server. Check that your phone is on the same Wi-Fi, then try again.",
          });
        } else {
          resolve(res);
        }
      }
    );
  });
}

/** Sends one action. The server checks it against this player's layout. */
export function sendInput(componentId: string, value: ControllerInputValue): void {
  // sentAt lets the developer mode measure the latency from the press to the console.
  const payload: PlayerInputPayload = { componentId, value, sentAt: Date.now() };
  connectPlayer().emit(EVENTS.PLAYER_INPUT, payload);
}
