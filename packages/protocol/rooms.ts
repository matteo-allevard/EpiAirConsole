import type { ControllerLayout } from "./controller";

export interface Player {
  id: string;
  pseudo: string;
  avatar: string;
}

export interface Room {
  code: string;
  createdAt: number;
  players: Player[];
  hostId: string | null;
  game: { name: string; layout: ControllerLayout } | null;
}

export interface CreateRoomResponse {
  code: string;
  joinPath: string;
}

export const ROOM_CODE_LENGTH = 4;
export const ROOM_CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

export const MAX_PLAYERS = 8;
export const PSEUDO_MIN = 2;
export const PSEUDO_MAX = 20;

export const AVATARS = ["🦊", "🐸", "🐙", "🦄", "🐲", "🐼", "🦁", "🐺"] as const;

export const EVENTS = {
  PLAYER_JOIN: "player:join",
  CONSOLE_SUBSCRIBE: "console:subscribe",
  ROOM_STATE: "room:state",
  GAME_START: "game:start",
  GAME_STOP: "game:stop",
  GAME_STARTED: "game:started",
  GAME_STOPPED: "game:stopped",
  /** Phone → server (`PlayerInputPayload`) → console (`PlayerInput`): one action of a player. */
  PLAYER_INPUT: "player:input",
  /** Console → server: the layout the game gives to some players. */
  CONTROLLER_SET: "controller:set",
  /** Server → one phone: the layout to show, or null for the waiting screen. */
  CONTROLLER_LAYOUT: "controller:layout",
} as const;

export interface PlayerJoinPayload {
  code: string;
  pseudo: string;
  avatar: string;
}

export type PlayerJoinResponse =
  { ok: true; playerId: string; isHost: boolean } | { ok: false; error: string };

export type ConsoleSubscribeResponse = { ok: true; room: Room } | { ok: false; error: string };

/** Phone → server. The server checks it against the player's layout before relaying it. */
export interface PlayerInputPayload {
  component: string;
  value: unknown;
}

/** Console → server. The server keeps the layout of each player and sends it to their phone. */
export interface ControllerSetPayload {
  playerIds: string[];
  layout: ControllerLayout;
}

export type ControllerSetResponse =
  { ok: true; playerIds: string[] } | { ok: false; error: string };
