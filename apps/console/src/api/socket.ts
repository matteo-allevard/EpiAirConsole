import { io, type Socket } from "socket.io-client";
import {
  EVENTS,
  type ConsoleSubscribeResponse,
  type ControllerLayout,
  type ControllerSetResponse,
  type PlayerInput,
  type Room,
} from "@byoc/protocol";

const SERVER_URL = import.meta.env.VITE_SERVER_URL ?? "http://localhost:3000";

let socket: Socket | null = null;

function connect(): Socket {
  if (socket) return socket;
  socket = io(SERVER_URL, { transports: ["websocket"] });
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

export function startDemoGame(code: string): void {
  connect().emit(EVENTS.GAME_START, {
    code,
    name: "demo",
    layout: {
      components: [
        { type: "label", text: "Demo game running" },
        { type: "button", id: "action", label: "Action" },
      ],
    },
  });
}

export function stopGame(code: string): void {
  connect().emit(EVENTS.GAME_STOP, { code });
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

/** Listens to the players' inputs, already checked by the server. Returns a function that stops. */
export function onPlayerInput(listener: (input: PlayerInput) => void): () => void {
  const s = connect();
  s.on(EVENTS.PLAYER_INPUT, listener);
  return () => s.off(EVENTS.PLAYER_INPUT, listener);
}
