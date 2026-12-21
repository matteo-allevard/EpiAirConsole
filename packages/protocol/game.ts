// Messages between the console (game host) and a game in its sandboxed iframe.
// See docs/adr/0005-sdk-architecture.md, sections 6 and 8.
import {
  parseFeedback,
  parseLayout,
  type ControllerLayout,
  type InputValue,
  type PlayerInput,
} from "./controller";

/** Version of the postMessage envelope. The console refuses any other value. */
export const GAME_PROTOCOL_VERSION = 1;

/** A player as a game sees them. */
export interface GamePlayer {
  id: string;
  pseudo: string;
  avatar: string;
  isHost: boolean;
  /** False while the player's phone is disconnected; they keep their seat. */
  connected: boolean;
}

/** Game → console: first message of the game, sent by `connect()`. */
export interface HelloMessage {
  type: "hello";
  payload: { sdkVersion: string };
}

/** Console → game: answer to `hello`. The game can start once it receives it. */
export interface WelcomeMessage {
  type: "welcome";
  payload: { players: GamePlayer[] };
}

/** Console → game: the full player list, sent each time it changes. */
export interface PlayersMessage {
  type: "players";
  payload: { players: GamePlayer[] };
}

/** Who a message is for: every player in the room, or some of them by id. */
export type PlayerTarget = "all" | string[];

/** Game → console: show this layout on the phones of `target`. */
export interface SetControllerMessage {
  type: "setController";
  payload: { target: PlayerTarget; layout: ControllerLayout };
}

/** Game → console: make the phones of `target` vibrate (E7-06). */
export interface FeedbackMessage {
  type: "feedback";
  payload: { target: PlayerTarget; feedback: { vibrate: number[] } };
}

/** Console → game: one action of one player, already checked by the server. */
export interface InputMessage {
  type: "input";
  payload: PlayerInput;
}

export type GameToConsoleMessage = HelloMessage | SetControllerMessage | FeedbackMessage;
export type ConsoleToGameMessage = WelcomeMessage | PlayersMessage | InputMessage;

/** What actually travels through postMessage. */
export type Envelope<M extends { type: string; payload: unknown }> = M & {
  byoc: typeof GAME_PROTOCOL_VERSION;
};

export type ParseResult<M> = { ok: true; message: M } | { ok: false; error: string };

export function toEnvelope<M extends { type: string; payload: unknown }>(message: M): Envelope<M> {
  return {
    byoc: GAME_PROTOCOL_VERSION,
    type: message.type,
    payload: message.payload,
  } as Envelope<M>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function isGamePlayer(value: unknown): value is GamePlayer {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    value.id.length > 0 &&
    typeof value.pseudo === "string" &&
    typeof value.avatar === "string" &&
    typeof value.isHost === "boolean" &&
    typeof value.connected === "boolean"
  );
}

function parsePlayers(payload: Record<string, unknown>): GamePlayer[] | string {
  const { players } = payload;
  if (!Array.isArray(players)) return "payload.players must be an array";
  const invalid = players.findIndex((player) => !isGamePlayer(player));
  if (invalid !== -1) return `payload.players[${invalid}] is not a valid player`;
  const ids = new Set(players.map((player: GamePlayer) => player.id));
  if (ids.size !== players.length) return "payload.players contains the same id twice";
  return players as GamePlayer[];
}

/** Checks the envelope and returns its type and payload. */
function parseEnvelope(
  data: unknown
): { ok: true; type: string; payload: Record<string, unknown> } | { ok: false; error: string } {
  if (!isRecord(data)) return { ok: false, error: "message is not an object" };
  if (data.byoc !== GAME_PROTOCOL_VERSION) {
    return { ok: false, error: `unsupported envelope version: ${String(data.byoc)}` };
  }
  if (typeof data.type !== "string") return { ok: false, error: "message has no type" };
  if (!isRecord(data.payload)) {
    return { ok: false, error: `"${data.type}" message has no payload object` };
  }
  return { ok: true, type: data.type, payload: data.payload };
}

function isPlayerTarget(target: unknown): target is PlayerTarget {
  return (
    target === "all" ||
    (Array.isArray(target) && target.every((id: unknown) => typeof id === "string" && id !== ""))
  );
}

/** Validates a message received by the console from a game. */
export function parseGameMessage(data: unknown): ParseResult<GameToConsoleMessage> {
  const envelope = parseEnvelope(data);
  if (!envelope.ok) return envelope;
  const { type, payload } = envelope;

  switch (type) {
    case "hello":
      if (typeof payload.sdkVersion !== "string" || payload.sdkVersion === "") {
        return { ok: false, error: '"hello" message needs a payload.sdkVersion string' };
      }
      return { ok: true, message: { type, payload: { sdkVersion: payload.sdkVersion } } };
    case "setController": {
      const { target } = payload;
      if (!isPlayerTarget(target)) {
        return {
          ok: false,
          error: '"setController" message: payload.target must be "all" or a list of player ids',
        };
      }
      const layout = parseLayout(payload.layout);
      if (!layout.ok) {
        return {
          ok: false,
          error: `"setController" message: invalid layout: ${layout.errors.join("; ")}`,
        };
      }
      return { ok: true, message: { type, payload: { target, layout: layout.layout } } };
    }
    case "feedback": {
      const { target } = payload;
      if (!isPlayerTarget(target)) {
        return {
          ok: false,
          error: '"feedback" message: payload.target must be "all" or a list of player ids',
        };
      }
      const feedback = parseFeedback(payload.feedback);
      if (!feedback.ok) return { ok: false, error: `"feedback" message: ${feedback.error}` };
      return { ok: true, message: { type, payload: { target, feedback: feedback.feedback } } };
    }
    default:
      return { ok: false, error: `unknown message type from the game: "${type}"` };
  }
}

/** Validates a message received by a game from the console. */
export function parseConsoleMessage(data: unknown): ParseResult<ConsoleToGameMessage> {
  const envelope = parseEnvelope(data);
  if (!envelope.ok) return envelope;
  const { type, payload } = envelope;

  switch (type) {
    case "welcome":
    case "players": {
      const players = parsePlayers(payload);
      if (typeof players === "string") return { ok: false, error: `"${type}" message: ${players}` };
      return { ok: true, message: { type, payload: { players } } };
    }
    case "input": {
      const { playerId, component, value } = payload;
      if (typeof playerId !== "string" || playerId === "") {
        return { ok: false, error: '"input" message needs a payload.playerId string' };
      }
      if (typeof component !== "string" || component === "") {
        return { ok: false, error: '"input" message needs a payload.component string' };
      }
      // The server already checked the value against the player's layout.
      if (!isRecord(value))
        return { ok: false, error: '"input" message needs a payload.value object' };
      return {
        ok: true,
        message: { type, payload: { playerId, component, value: value as unknown as InputValue } },
      };
    }
    default:
      return { ok: false, error: `unknown message type from the console: "${type}"` };
  }
}
