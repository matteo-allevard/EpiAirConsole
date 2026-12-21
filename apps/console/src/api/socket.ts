import { io, type Socket } from "socket.io-client";
import {
  EVENTS,
  type ConsoleSubscribeResponse,
  type ControllerLayout,
  type ControllerSetResponse,
  type FeedbackSetResponse,
  type FeedbackSpec,
  type GameEndPayload,
  type GameLayout,
  type GameResults,
  type GameStatusPayload,
  type GameStopPayload,
  type PlayerInputEvent,
  type Room,
} from "@byoc/protocol";
import { serverBaseUrl } from "@byoc/ui";

// "" in development: the Vite dev server forwards /socket.io to the real-time server.
const SERVER_URL = serverBaseUrl(import.meta.env.VITE_SERVER_URL);

let socket: Socket | null = null;

/** The console's single connection to the server (shared with the developer mode). */
export function connect(): Socket {
  if (socket) return socket;
  const options = { transports: ["websocket"] };
  socket = SERVER_URL ? io(SERVER_URL, options) : io(options);
  return socket;
}

export function subscribeToRoom(code: string): Promise<Room> {
  return new Promise((resolve, reject) => {
    const s = connect();
    s.emit(EVENTS.CONSOLE_SUBSCRIBE, { code }, (res: ConsoleSubscribeResponse) => {
      if (res.ok) resolve(res.room);
      else reject(new Error(res.error));
    });
  });
}

export function onRoomState(cb: (room: Room) => void): () => void {
  const s = connect();
  s.on(EVENTS.ROOM_STATE, cb);
  return () => s.off(EVENTS.ROOM_STATE, cb);
}

/** Demo game: every controller component, to try them on a phone or in the simulator. */
export const DEMO_LAYOUT: GameLayout = {
  id: "demo",
  components: [
    { id: "title", type: "label", text: "Demo game running" },
    { id: "stick", type: "joystick", label: "Move" },
    { id: "pad", type: "dpad", label: "Direction pad" },
    { id: "a", type: "button", label: "Jump", icon: "A" },
    { id: "b", type: "button", label: "Dash", icon: "B" },
    { id: "action", type: "button", label: "Action", size: "large" },
  ],
};

export function startDemoGame(code: string): void {
  connect().emit(EVENTS.GAME_START, { code, name: "demo", layout: DEMO_LAYOUT });
}

/** Placeholder layout shown while the game's iframe connects and sends its own via setController. */
const LOADING_LAYOUT: ControllerLayout = {
  id: "loading",
  components: [{ id: "loading", type: "label", text: "Loading…" }],
};

/** Starts a catalog game by ID. The game's iframe replaces this layout within a tick. */
export function startGame(code: string, gameId: string): void {
  connect().emit(EVENTS.GAME_START, {
    code,
    name: gameId,
    layout: LOADING_LAYOUT,
  });
}

/** Listens to the players' inputs, already checked by the server. Returns a function that stops. */
export function onPlayerInput(cb: (input: PlayerInputEvent) => void): () => void {
  const s = connect();
  s.on(EVENTS.PLAYER_INPUT, cb);
  return () => s.off(EVENTS.PLAYER_INPUT, cb);
}

/** Round trip to the server, in milliseconds (developer mode). */
export function ping(timeoutMs = 2000): Promise<number> {
  const sentAt = performance.now();
  return new Promise((resolve, reject) => {
    connect()
      .timeout(timeoutMs)
      .emit(EVENTS.PING, sentAt, (err: Error | null) => {
        if (err) reject(err);
        else resolve(performance.now() - sentAt);
      });
  });
}

/** Stops the room's game. `crashed` tells the phones the platform stopped it (E4-05). */
export function stopGame(code: string, reason: GameStopPayload["reason"] = "stopped"): void {
  const payload: GameStopPayload = { code, reason };
  connect().emit(EVENTS.GAME_STOP, payload);
}

/** Tells the phones that the game is paused or not, and whose turn it is. */
export function setGameStatus(status: GameStatusPayload): void {
  connect().emit(EVENTS.GAME_STATUS, status);
}

/** The game is over: the server sends each phone its result, the room stays (E4-04). */
export function endGame(results: GameResults): void {
  const payload: GameEndPayload = { results };
  connect().emit(EVENTS.GAME_END, payload);
}

/** Sends the layout a game gives to some players. The server forwards it to their phones only. */
export function setController(
  playerIds: string[],
  layout: ControllerLayout
): Promise<ControllerSetResponse> {
  return new Promise((resolve) => {
    connect().emit(EVENTS.CONTROLLER_SET, { playerIds, layout }, resolve);
  });
}

/** Sends a feedback (sound / vibration) for some players. The server relays it to their phones. */
export function setFeedback(
  playerIds: string[],
  feedback: FeedbackSpec
): Promise<FeedbackSetResponse> {
  return new Promise((resolve) => {
    connect().emit(EVENTS.FEEDBACK_SET, { playerIds, feedback }, resolve);
  });
}
