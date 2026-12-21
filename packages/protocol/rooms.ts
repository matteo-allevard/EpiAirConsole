import type { ControllerInputValue, ControllerLayout } from "./controller";
import type { FeedbackSpec, Scores } from "./game";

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
  game: RoomGame | null;
}

/** The game running in a room, as the server knows it. It keeps no game state (ADR 0005 §1). */
export interface RoomGame {
  /** The game's id in the catalog. */
  name: string;
  /** The layout given to the phones when the game starts, before the game sends its own. */
  layout: ControllerLayout;
  /** True while the host has paused the game. */
  paused: boolean;
  /** Ids of the players whose turn it is, display only (`game.setTurn`). */
  turn: string[];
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

  /** Console → server (`GameStatusPayload`): the game was paused or resumed, or the turn changed. */
  GAME_STATUS: "game:status",
  /** Console → server (`GameEndPayload`): the game is over, with its results. */
  GAME_END: "game:end",
  /** Server → one phone (`PlayerStatus`): pause and turn, as this player sees them. */
  PLAYER_STATUS: "player:status",
  /** Server → one phone (`PlayerGameOver`): why the game stopped and this player's result. */
  PLAYER_GAME_OVER: "player:game-over",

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

/** Console → server: why the console stops a game. A crash tells the phones what happened (E4-05). */
export interface GameStopPayload {
  code: string;
  reason?: "stopped" | "crashed";
}

/** Console → server: the status the phones show. Sent each time it changes. */
export interface GameStatusPayload {
  paused: boolean;
  turn: string[];
}

/** The outcome of a game, sent by the game with `game.end()` (ADR 0005 §6, E4-04). */
export interface GameResults {
  /** The game's id in the catalog. */
  gameId: string;
  /** Player ids, the winner first. Players left out are not ranked. */
  ranking: string[];
  scores: Scores;
}

/** Console → server: the game is over. */
export interface GameEndPayload {
  results: GameResults;
}

/** Server → one phone: what the phone shows over its controller. */
export interface PlayerStatus {
  paused: boolean;
  yourTurn: boolean;
}

/** Server → one phone, when a game stops: shown on the waiting screen. */
export interface PlayerGameOver {
  /** `ended`: the game finished; `stopped`: the host stopped it; `crashed`: the platform did. */
  reason: "ended" | "stopped" | "crashed";
  /** This player's place, from 1, or null when the game did not rank them. */
  rank: number | null;
  /** How many players the game ranked. */
  ranked: number;
  score: number | null;
}
