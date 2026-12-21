import {
  parseGameMessage,
  toEnvelope,
  type ConsoleToGameMessage,
  type ControllerLayout,
  type FeedbackSpec,
  type GamePlayer,
  type PlayerInput,
  type Scores,
} from "@byoc/protocol";

/** The parts of `window` the host listens on, so that tests can pass a fake one. */
export type HostWindow = Pick<Window, "addEventListener" | "removeEventListener">;

/** The game iframe's window: the only one the host talks to. */
export type GameWindow = Pick<Window, "postMessage">;

/** A game that has not called `connect()` after this long is unloaded (ADR 0005 §7). */
export const CONNECT_TIMEOUT_MS = 10_000;
/** The console checks the game's health this often. */
export const HEARTBEAT_INTERVAL_MS = 1_000;
/** A game that misses this many heartbeats in a row is unloaded. */
export const MAX_MISSED_HEARTBEATS = 3;

/** Why the platform stopped a game (E7-07). */
export type CrashReason = "timeout" | "unresponsive" | "error";

export interface GameCrash {
  reason: CrashReason;
  /** What happened, for the developer: the game's error, or what the console waited for. */
  message: string;
}

export interface Achievement {
  playerId: string;
  id: string;
  title: string;
}

/** What the game reported when it ended: the ranking, the winner first, and every score. */
export interface GameOutcome {
  ranking: string[];
  scores: Scores;
}

export interface GameHostOptions {
  /** Window that receives the game's messages, usually the console's own `window`. */
  hostWindow: HostWindow;
  /** Returns the iframe's current window, or null while it is not loaded. */
  getGameWindow: () => GameWindow | null;
  /** Players of the room when the game starts. */
  players: readonly GamePlayer[];
  /** Called once the game has called `connect()`. */
  onReady?: (info: { sdkVersion: string }) => void;
  /** Called for each message that breaks the contract. The game keeps running (ADR 0005 §7). */
  onInvalidMessage?: (error: string, data: unknown) => void;
  /** Called when the game gives a layout to some players: the console sends it to the server. */
  onSetController?: (request: { playerIds: string[]; layout: ControllerLayout }) => void;
  /** Called when the game asks some players' phones to play a sound / vibrate. */
  onFeedback?: (request: { playerIds: string[]; feedback: FeedbackSpec }) => void;
  /** Called when the turn changes, with the players whose turn it is (none: `[]`). */
  onTurn?: (playerIds: string[]) => void;
  /** Called when scores change, with every score known so far. */
  onScores?: (scores: Scores) => void;
  /** Called when a player unlocks an achievement. */
  onAchievement?: (achievement: Achievement) => void;
  /** Called once when the game ends. The host stops: unload the game. */
  onEnd?: (outcome: GameOutcome) => void;
  /** Called once when the game must be unloaded: no `connect()`, frozen, or an uncaught error. */
  onCrash?: (crash: GameCrash) => void;
  connectTimeoutMs?: number;
  heartbeatIntervalMs?: number;
  maxMissedHeartbeats?: number;
}

/**
 * Console side of the link with a game: answers its `hello`, then keeps its player list up to date.
 * Only messages whose source is the game's iframe are read (ADR 0005 §8).
 */
export class GameHost {
  #players: readonly GamePlayer[];
  #ready = false;
  #paused = false;
  /** Set once the game ended or crashed: the host ignores it from then on. */
  #finished = false;
  #scores: Scores = {};
  #heartbeatsSent = 0;
  #heartbeatsAnswered = 0;
  #connectTimer: ReturnType<typeof setTimeout> | null = null;
  #heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  readonly #options: GameHostOptions;
  readonly #listener = (event: MessageEvent) => this.handleMessage(event);

  constructor(options: GameHostOptions) {
    this.#options = options;
    this.#players = options.players;
  }

  get ready(): boolean {
    return this.#ready;
  }

  get paused(): boolean {
    return this.#paused;
  }

  /** Starts listening to the game, and the clock of `connect()`. */
  start(): void {
    this.#options.hostWindow.addEventListener("message", this.#listener);
    const timeoutMs = this.#options.connectTimeoutMs ?? CONNECT_TIMEOUT_MS;
    this.#connectTimer = setTimeout(() => {
      this.#crash("timeout", `The game did not call connect() within ${timeoutMs / 1000} s.`);
    }, timeoutMs);
  }

  stop(): void {
    this.#options.hostWindow.removeEventListener("message", this.#listener);
    this.#clearTimers();
  }

  /**
   * Pauses the game: it gets `pause`, and no input until `resume()`. Before the game is connected,
   * the pause is kept and sent right after `start`.
   */
  pause(): void {
    if (this.#finished || this.#paused) return;
    this.#paused = true;
    if (this.#ready) this.#send({ type: "pause", payload: {} });
  }

  resume(): void {
    if (this.#finished || !this.#paused) return;
    this.#paused = false;
    if (this.#ready) this.#send({ type: "resume", payload: {} });
  }

  /** Sends the new player list to the game, once it is connected. */
  setPlayers(players: readonly GamePlayer[]): void {
    this.#players = players;
    if (this.#ready) this.#send({ type: "players", payload: { players: [...players] } });
  }

  /** Passes one player's input, already checked by the server, to the game. */
  sendInput(input: PlayerInput): void {
    // No input during a pause. An input may also arrive just after its player left the room.
    if (!this.#ready || this.#paused || this.#finished) return;
    if (!this.#players.some((player) => player.id === input.playerId)) return;
    this.#send({ type: "input", payload: input });
  }

  handleMessage(event: Pick<MessageEvent, "data" | "source">): void {
    const gameWindow = this.#options.getGameWindow();
    // Anything not sent by the game's own iframe is none of the host's business.
    if (this.#finished || !gameWindow || event.source !== gameWindow) return;

    const result = parseGameMessage(event.data);
    if (!result.ok) {
      this.#options.onInvalidMessage?.(result.error, event.data);
      return;
    }

    const { message } = result;
    switch (message.type) {
      case "hello":
        // A reloaded game says hello again: it gets the current list again, and starts again.
        this.#ready = true;
        if (this.#connectTimer) clearTimeout(this.#connectTimer);
        this.#connectTimer = null;
        this.#send({ type: "welcome", payload: { players: [...this.#players] } });
        this.#send({ type: "start", payload: {} });
        if (this.#paused) this.#send({ type: "pause", payload: {} });
        this.#startHeartbeat();
        this.#options.onReady?.({ sdkVersion: message.payload.sdkVersion });
        break;
      case "heartbeat":
        this.#heartbeatsAnswered = Math.max(this.#heartbeatsAnswered, message.payload.seq);
        break;
      case "setTurn":
        this.#options.onTurn?.(this.#knownIds(message.payload.playerIds, "setTurn", event.data));
        break;
      case "setScores": {
        const ids = this.#knownIds(Object.keys(message.payload.scores), "setScores", event.data);
        if (ids.length === 0) break;
        for (const id of ids) this.#scores[id] = message.payload.scores[id]!;
        this.#options.onScores?.({ ...this.#scores });
        break;
      }
      case "achievement": {
        const [playerId] = this.#knownIds([message.payload.playerId], "achievement", event.data);
        if (playerId) this.#options.onAchievement?.({ ...message.payload, playerId });
        break;
      }
      case "end": {
        const ranking = this.#knownIds(message.payload.ranking, "end", event.data);
        for (const [id, score] of Object.entries(message.payload.scores)) {
          if (this.#players.some((player) => player.id === id)) this.#scores[id] = score;
        }
        this.#finish();
        this.#options.onEnd?.({ ranking, scores: { ...this.#scores } });
        break;
      }
      case "error":
        this.#crash("error", message.payload.message);
        break;
      case "setController": {
        const { target, layout } = message.payload;
        const known = new Set(this.#players.map((player) => player.id));
        const playerIds = target === "all" ? [...known] : target.filter((id) => known.has(id));
        if (target !== "all" && playerIds.length < target.length) {
          const unknown = target.filter((id) => !known.has(id));
          this.#options.onInvalidMessage?.(
            `"setController" message: unknown player ${unknown.map((id) => `"${id}"`).join(", ")}`,
            event.data
          );
        }
        if (playerIds.length > 0) this.#options.onSetController?.({ playerIds, layout });
        break;
      }
      case "feedback": {
        const { target, feedback } = message.payload;
        const known = new Set(this.#players.map((player) => player.id));
        const playerIds = target === "all" ? [...known] : target.filter((id) => known.has(id));
        if (target !== "all" && playerIds.length < target.length) {
          const unknown = target.filter((id) => !known.has(id));
          this.#options.onInvalidMessage?.(
            `"feedback" message: unknown player ${unknown.map((id) => `"${id}"`).join(", ")}`,
            event.data
          );
        }
        if (playerIds.length > 0) this.#options.onFeedback?.({ playerIds, feedback });
        break;
      }
    }
  }

  /** Keeps the ids of players in the room, and reports the others as invalid. */
  #knownIds(ids: readonly string[], type: string, data: unknown): string[] {
    const known = new Set(this.#players.map((player) => player.id));
    const unknown = ids.filter((id) => !known.has(id));
    if (unknown.length > 0) {
      this.#options.onInvalidMessage?.(
        `"${type}" message: unknown player ${unknown.map((id) => `"${id}"`).join(", ")}`,
        data
      );
    }
    return ids.filter((id) => known.has(id));
  }

  #startHeartbeat(): void {
    if (this.#heartbeatTimer) return;
    const max = this.#options.maxMissedHeartbeats ?? MAX_MISSED_HEARTBEATS;
    const intervalMs = this.#options.heartbeatIntervalMs ?? HEARTBEAT_INTERVAL_MS;
    this.#heartbeatTimer = setInterval(() => {
      if (this.#heartbeatsSent - this.#heartbeatsAnswered >= max) {
        this.#crash("unresponsive", `The game missed ${max} heartbeats in a row.`);
        return;
      }
      this.#heartbeatsSent += 1;
      this.#send({ type: "heartbeat", payload: { seq: this.#heartbeatsSent } });
    }, intervalMs);
  }

  #crash(reason: CrashReason, message: string): void {
    if (this.#finished) return;
    this.#finish();
    this.#options.onCrash?.({ reason, message });
  }

  #finish(): void {
    this.#finished = true;
    this.#clearTimers();
  }

  #clearTimers(): void {
    if (this.#connectTimer) clearTimeout(this.#connectTimer);
    if (this.#heartbeatTimer) clearInterval(this.#heartbeatTimer);
    this.#connectTimer = null;
    this.#heartbeatTimer = null;
  }

  #send(message: ConsoleToGameMessage): void {
    // The iframe's origin is "null" (no allow-same-origin): "*" is the only possible target.
    // Never send anything the game should not see: no session token, no other room's data.
    this.#options.getGameWindow()?.postMessage(toEnvelope(message), "*");
  }
}
