import type { ControllerInputValue, ControllerLayout } from "./controller";

export interface Player {
  id: string;
  pseudo: string;
  avatar: string;
}

/** The controller layout a game shows on the phones (see controller.ts). */
export type GameLayout = ControllerLayout;

export interface Room {
  code: string;
  createdAt: number;
  players: Player[];
  hostId: string | null;
  game: { name: string; layout: GameLayout } | null;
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
  PLAYER_INPUT: "player:input",
  /** Developer mode: the server answers with the same value, to measure the round trip. */
  PING: "dev:ping",
} as const;

export interface PlayerJoinPayload {
  code: string;
  pseudo: string;
  avatar: string;
}

export type PlayerJoinResponse =
  { ok: true; playerId: string; isHost: boolean } | { ok: false; error: string };

export type ConsoleSubscribeResponse = { ok: true; room: Room } | { ok: false; error: string };

export interface PlayerInputPayload {
  componentId: string;
  value: ControllerInputValue;
  /** Date.now() on the phone when the input happened. Used by the developer mode latency. */
  sentAt?: number;
}

/** What the console receives for each input accepted by the server. */
export interface PlayerInputEvent extends PlayerInputPayload {
  playerId: string;
}
