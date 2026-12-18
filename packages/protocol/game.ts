// Messages between the console (game host) and a game in its sandboxed iframe.
// See docs/adr/0005-sdk-architecture.md, sections 6 and 8.
import {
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

/** Console → game: one action of one player, already checked by the server. */
export interface InputMessage {
  type: "input";
  payload: PlayerInput;
}

/** Waveform accepted by the controller's WebAudio synth. */
export type Waveform = "sine" | "square" | "sawtooth" | "triangle";

/** A one-shot sound, fully described by recipe (no asset file to load). */
export interface SoundSpec {
  waveform: Waveform;
  /** Start frequency in Hz. */
  frequency: number;
  /** End frequency in Hz (exponential ramp over `durationMs`). */
  frequencyEnd: number;
  /** Duration in milliseconds, 1 to 5000. */
  durationMs: number;
  /** Optional 5th harmonic multiplier (e.g. 1.5 → bright bell). Silent if absent. */
  harmonic?: number;
  /** Stereo pan, -1 (left) to +1 (right). Default 0. */
  pan?: number;
  /** 0 to 1. Default 0.5. */
  volume?: number;
  /** Multiplier offset: freq *= (1 + pitchShift). Default 0. */
  pitchShift?: number;
  /** Delay before playing, in ms (echo). Default 0. */
  delayMs?: number;
}

/** Continuous tone (two detuned oscillators, frequency follows `hotness`). */
export interface QteFeedback {
  state: "start" | "update" | "stop";
  /** 0..1. Required for "update": 0 = cold (dissonant), 1 = perfect (unison). */
  hotness?: number;
}

/** What the game asks the phone to do for one player. Every field is optional. */
export interface FeedbackSpec {
  sound?: SoundSpec;
  /** Vibration pattern, same as `navigator.vibrate` (ms array: [vibrate, pause, vibrate, ...]). */
  vibrate?: number[];
  /** Continuous harmony tone, for QTE-style mechanics. */
  qte?: QteFeedback;
}

/** Game → console: play a sound, vibrate, or drive the QTE tone on the phones of `target`. */
export interface FeedbackMessage {
  type: "feedback";
  payload: { target: PlayerTarget; feedback: FeedbackSpec };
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

const WAVEFORMS: readonly Waveform[] = ["sine", "square", "sawtooth", "triangle"];

function parseSoundSpec(value: unknown): SoundSpec | string {
  if (!isRecord(value)) return "sound must be an object";
  const { waveform, frequency, frequencyEnd, durationMs } = value;
  if (typeof waveform !== "string" || !WAVEFORMS.includes(waveform as Waveform)) {
    return `sound.waveform must be one of ${WAVEFORMS.join(", ")}`;
  }
  if (typeof frequency !== "number" || !Number.isFinite(frequency) || frequency < 20) {
    return "sound.frequency must be a number >= 20";
  }
  if (typeof frequencyEnd !== "number" || !Number.isFinite(frequencyEnd) || frequencyEnd < 20) {
    return "sound.frequencyEnd must be a number >= 20";
  }
  if (
    typeof durationMs !== "number" ||
    !Number.isFinite(durationMs) ||
    durationMs < 1 ||
    durationMs > 5000
  ) {
    return "sound.durationMs must be a number between 1 and 5000";
  }
  for (const key of ["harmonic", "pan", "volume", "pitchShift", "delayMs"] as const) {
    const v = value[key];
    if (v !== undefined && (typeof v !== "number" || !Number.isFinite(v))) {
      return `sound.${key} must be a number`;
    }
  }
  const out: SoundSpec = {
    waveform: waveform as Waveform,
    frequency,
    frequencyEnd,
    durationMs,
  };
  if (typeof value.harmonic === "number") out.harmonic = value.harmonic;
  if (typeof value.pan === "number") out.pan = Math.max(-1, Math.min(1, value.pan));
  if (typeof value.volume === "number") out.volume = Math.max(0, Math.min(1, value.volume));
  if (typeof value.pitchShift === "number") {
    out.pitchShift = Math.max(-1, Math.min(1, value.pitchShift));
  }
  if (typeof value.delayMs === "number") out.delayMs = Math.max(0, Math.min(2000, value.delayMs));
  return out;
}

function parseFeedbackSpec(value: unknown): FeedbackSpec | string {
  if (!isRecord(value)) return "feedback must be an object";
  const out: FeedbackSpec = {};
  if (value.sound !== undefined) {
    const parsed = parseSoundSpec(value.sound);
    if (typeof parsed === "string") return parsed;
    out.sound = parsed;
  }
  if (value.vibrate !== undefined) {
    if (
      !Array.isArray(value.vibrate) ||
      !value.vibrate.every(
        (n) => typeof n === "number" && Number.isFinite(n) && n >= 0 && n <= 5000
      )
    ) {
      return "feedback.vibrate must be an array of non-negative numbers (ms)";
    }
    out.vibrate = value.vibrate as number[];
  }
  if (value.qte !== undefined) {
    if (!isRecord(value.qte)) return "feedback.qte must be an object";
    const { state, hotness } = value.qte;
    if (state !== "start" && state !== "update" && state !== "stop") {
      return 'feedback.qte.state must be "start", "update" or "stop"';
    }
    if (state === "update" && (typeof hotness !== "number" || !Number.isFinite(hotness))) {
      return 'feedback.qte.hotness (number 0..1) is required when state is "update"';
    }
    out.qte = {
      state,
      ...(typeof hotness === "number" ? { hotness: Math.max(0, Math.min(1, hotness)) } : {}),
    };
  }
  return out;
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
      const validTarget =
        target === "all" ||
        (Array.isArray(target) &&
          target.every((id: unknown) => typeof id === "string" && id !== ""));
      if (!validTarget) {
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
      return {
        ok: true,
        message: { type, payload: { target: target as PlayerTarget, layout: layout.layout } },
      };
    }
    case "feedback": {
      const { target } = payload;
      const validTarget =
        target === "all" ||
        (Array.isArray(target) &&
          target.every((id: unknown) => typeof id === "string" && id !== ""));
      if (!validTarget) {
        return {
          ok: false,
          error: '"feedback" message: payload.target must be "all" or a list of player ids',
        };
      }
      const feedback = parseFeedbackSpec(payload.feedback);
      if (typeof feedback === "string") {
        return { ok: false, error: `"feedback" message: ${feedback}` };
      }
      return {
        ok: true,
        message: { type, payload: { target: target as PlayerTarget, feedback } },
      };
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
