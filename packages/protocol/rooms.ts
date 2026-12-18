import type { ControllerInputValue, ControllerLayout } from "./controller";
import type { FeedbackSpec } from "./game";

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
  /** Phone → server (`PlayerInputPayload`) → console (`PlayerInputEvent`): one action of a player. */
  PLAYER_INPUT: "player:input",
  /** Console → server: the layout the game gives to some players. */
  CONTROLLER_SET: "controller:set",
  /** Console → server: a sound / vibration for some players. */
  FEEDBACK_SET: "feedback:set",
  /** Server → one phone: a sound / vibration to play. */
  PLAYER_FEEDBACK: "player:feedback",

  PLAYER_LAYOUT: "player:layout",

  /** Server → one phone: the layout to show, or null for the waiting screen. */
  CONTROLLER_LAYOUT: "controller:layout",
  /** Developer mode: the server answers with the same value, to measure the round trip. */
  PING: "dev:ping",
} as const;

export interface PlayerJoinPayload {
  code: string;
  pseudo: string;
  avatar: string;
}

export interface SetControllerPayload {
  code: string;
  playerIds: string[];
  layout: ControllerLayout;
}

export type PlayerJoinResponse =
  { ok: true; playerId: string; isHost: boolean } | { ok: false; error: string };

export type ConsoleSubscribeResponse = { ok: true; room: Room } | { ok: false; error: string };

/** Phone → server. The server checks it against the player's layout before relaying it. */
export interface PlayerInputPayload {
  /** The `id` of the component in the player's layout. */
  componentId: string;
  value: ControllerInputValue;
  /** Date.now() on the phone when the input happened. Used by the developer mode latency. */
  sentAt?: number;
}

/**
 * Server → console: an input the server accepted. The console hands it to the game as a
 * `PlayerInput` (`{ playerId, component, value }`, ADR 0005 §6).
 */
export interface PlayerInputEvent extends PlayerInputPayload {
  playerId: string;
}

/** Console → server. The server keeps the layout of each player and sends it to their phone. */
export interface ControllerSetPayload {
  playerIds: string[];
  layout: ControllerLayout;
}

export type ControllerSetResponse =
  { ok: true; playerIds: string[] } | { ok: false; error: string };

/** Console → server. Sound / vibration to play on the phones of `playerIds`. */
export interface FeedbackSetPayload {
  playerIds: string[];
  feedback: FeedbackSpec;
}

export type FeedbackSetResponse = { ok: true; playerIds: string[] } | { ok: false; error: string };
