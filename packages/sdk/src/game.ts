import {
  parseLayout,
  type ConsoleToGameMessage,
  type ControllerLayout,
  type FeedbackSpec,
  type GamePlayer,
  type PlayerInput,
  type Scores,
  ACHIEVEMENT_ID_MAX,
  ACHIEVEMENT_TITLE_MAX,
  GAME_ERROR_MAX,
} from "@byoc/protocol";
import { createWindowBridge, type Bridge } from "./bridge";
import { diffPlayers } from "./players";
import { SDK_VERSION } from "./version";

export type Player = Readonly<GamePlayer>;

export interface GameEvents {
  playerJoin: (player: Player) => void;
  playerLeave: (player: Player) => void;
  playerReconnect: (player: Player) => void;
  /** One action of one player on a component of their layout, already checked by the server. */
  input: (input: Readonly<PlayerInput>) => void;
  /** The platform starts the game, right after `connect()` resolves. */
  start: () => void;
  /** The host paused the game: stop the clocks. No input arrives until `resume`. */
  pause: () => void;
  /** The host resumed the game. */
  resume: () => void;
}

/**
 * Where the game is: `ready` once connected, `running` after `start`, `paused` between `pause`
 * and `resume`, `ended` after `end()`.
 */
export type GameState = "ready" | "running" | "paused" | "ended";

/** What `game.end()` takes: the ranking, the winner first, and optionally the final scores. */
export interface GameEnd {
  ranking: readonly string[];
  scores?: Readonly<Scores>;
}

/** Who a layout or a feedback is for: `"all"` the players in the room, one player id, or several. */
export type ControllerTarget = "all" | string | readonly string[];

export interface ConnectOptions {
  /** Where messages go. Defaults to postMessage with the console around the iframe. */
  bridge?: Bridge;
  /** How long to wait for the console before `connect()` fails. Defaults to 10 seconds (ADR 0005 §7). */
  timeoutMs?: number;
  /**
   * Where uncaught errors are watched, to report them to the console, which then unloads the game
   * (ADR 0005 §7). Defaults to `window` with the default bridge, and to nothing with a custom one.
   */
  errorSource?: ErrorSource | null;
}

/** The parts of `window` the SDK watches for uncaught errors. */
export type ErrorSource = Pick<Window, "addEventListener" | "removeEventListener">;

export const DEFAULT_CONNECT_TIMEOUT_MS = 10_000;

function freeze(players: readonly GamePlayer[]): readonly Player[] {
  return Object.freeze(players.map((player) => Object.freeze({ ...player })));
}

function checkScores(scores: Readonly<Scores>, method: string): Scores {
  if (typeof scores !== "object" || scores === null || Array.isArray(scores)) {
    throw new TypeError(`${method}: scores must be an object of numbers, by player id`);
  }
  for (const [id, score] of Object.entries(scores)) {
    if (typeof score !== "number" || !Number.isFinite(score)) {
      throw new TypeError(`${method}: the score of "${id}" must be a finite number`);
    }
  }
  return { ...scores };
}

function errorText(reason: unknown): string {
  if (reason instanceof Error) return reason.stack ?? `${reason.name}: ${reason.message}`;
  return String(reason);
}

function resolveTarget(target: ControllerTarget): "all" | string[] {
  const ids = target === "all" ? "all" : typeof target === "string" ? [target] : [...target];
  if (ids !== "all" && !ids.every((id) => typeof id === "string" && id !== "")) {
    throw new TypeError('target must be "all", a player id or a list of player ids');
  }
  return ids;
}

/** A running game, connected to the console. Get it with `connect()`. */
export class Game {
  #players: readonly Player[];
  readonly #handlers: { [E in keyof GameEvents]: Set<GameEvents[E]> } = {
    playerJoin: new Set(),
    playerLeave: new Set(),
    playerReconnect: new Set(),
    input: new Set(),
    start: new Set(),
    pause: new Set(),
    resume: new Set(),
  };
  readonly #bridge: Bridge;
  #state: GameState = "ready";

  /** @internal Use `connect()`. */
  constructor(players: readonly GamePlayer[], bridge: Bridge) {
    this.#players = freeze(players);
    this.#bridge = bridge;
  }

  /** Everyone in the room, including players whose phone is disconnected (`connected: false`). */
  get players(): readonly Player[] {
    return this.#players;
  }

  /** Where the game is in its lifecycle. */
  get state(): GameState {
    return this.#state;
  }

  /** Listens to an event. Returns a function that removes the handler. */
  on<E extends keyof GameEvents>(event: E, handler: GameEvents[E]): () => void {
    const handlers = this.#handlers[event] as Set<GameEvents[E]>;
    handlers.add(handler);
    return () => {
      handlers.delete(handler);
    };
  }

  /**
   * Shows a layout on the phones of `target`: `"all"` (the players in the room now), one player
   * id, or a list of ids. It replaces the layout those phones had. Players who join later get
   * nothing until the game gives them a layout.
   *
   * Throws if the layout breaks the rules of the SDK reference, with every problem in the message.
   */
  setController(target: ControllerTarget, layout: ControllerLayout): void {
    const ids = resolveTarget(target);
    const result = parseLayout(layout);
    if (!result.ok) {
      throw new TypeError(`setController: invalid layout\n- ${result.errors.join("\n- ")}`);
    }
    this.#bridge.send({ type: "setController", payload: { target: ids, layout: result.layout } });
  }

  /**
   * Plays a sound, vibrates, or drives the continuous harmony tone on the phones of `target`.
   * Each phone plays the feedback in its own audio output — a player with headphones hears
   * it in their ears, spatialised by `pan`, `pitchShift` and `delayMs`.
   *
   * `sound` is a recipe (`waveform`, `frequency`, `frequencyEnd`, `durationMs`, …) — no asset
   * file is loaded. `qte` drives a continuous detuned tone the game can steer with `hotness`.
   * `vibrate` uses the phone's vibration motor.
   *
   * Any field may be omitted; an empty feedback is a no-op.
   */
  feedback(target: ControllerTarget, feedback: FeedbackSpec): void {
    const ids = resolveTarget(target);
    this.#bridge.send({ type: "feedback", payload: { target: ids, feedback } });
  }

  /**
   * Tells the phones and the console whose turn it is: one player id, several, `"all"` or `[]`
   * for nobody. Display only: the turn itself is enforced by the layouts (ADR 0005 §1).
   */
  setTurn(target: ControllerTarget | readonly []): void {
    this.#checkNotEnded("setTurn");
    const ids = resolveTarget(target);
    const playerIds = ids === "all" ? this.#players.map((player) => player.id) : [...new Set(ids)];
    this.#bridge.send({ type: "setTurn", payload: { playerIds } });
  }

  /** Sets the score of some players, by id. The others keep theirs. Shown on the end screen. */
  setScores(scores: Readonly<Scores>): void {
    this.#checkNotEnded("setScores");
    this.#bridge.send({ type: "setScores", payload: { scores: checkScores(scores, "setScores") } });
  }

  /**
   * A player unlocked an achievement: the console shows it during the session. `title` is the
   * text shown, `id` by default. An achievement of a guest is not saved.
   */
  unlockAchievement(playerId: string, id: string, title: string = id): void {
    this.#checkNotEnded("unlockAchievement");
    if (typeof playerId !== "string" || playerId === "") {
      throw new TypeError("unlockAchievement: playerId must be a player id");
    }
    if (typeof id !== "string" || id.trim() === "" || id.trim().length > ACHIEVEMENT_ID_MAX) {
      throw new TypeError(`unlockAchievement: id must have 1 to ${ACHIEVEMENT_ID_MAX} characters`);
    }
    if (
      typeof title !== "string" ||
      title.trim() === "" ||
      title.trim().length > ACHIEVEMENT_TITLE_MAX
    ) {
      throw new TypeError(
        `unlockAchievement: title must have 1 to ${ACHIEVEMENT_TITLE_MAX} characters`
      );
    }
    this.#bridge.send({
      type: "achievement",
      payload: { playerId, id: id.trim(), title: title.trim() },
    });
  }

  /**
   * Ends the game. The console shows the ranking (the winner first) and the scores, then lets the
   * host play again or choose another game, without the players reconnecting. Call it once.
   */
  end(result: GameEnd): void {
    this.#checkNotEnded("end");
    const ranking = result?.ranking;
    if (!Array.isArray(ranking) || !ranking.every((id) => typeof id === "string" && id !== "")) {
      throw new TypeError("end: ranking must be a list of player ids, the winner first");
    }
    if (new Set(ranking).size !== ranking.length) {
      throw new TypeError("end: ranking contains the same player twice");
    }
    const scores = result.scores === undefined ? {} : checkScores(result.scores, "end");
    this.#state = "ended";
    this.#bridge.send({ type: "end", payload: { ranking: [...ranking], scores } });
  }

  /** @internal Reports an uncaught error: the console unloads the game. */
  reportError(reason: unknown): void {
    this.#bridge.send({
      type: "error",
      payload: { message: errorText(reason).slice(0, GAME_ERROR_MAX) || "Unknown error" },
    });
  }

  /** @internal Called by the bridge with each console message. */
  receive(message: ConsoleToGameMessage): void {
    switch (message.type) {
      case "heartbeat":
        // Answered here, whatever the game does: only a frozen game misses it (ADR 0005 §7).
        this.#bridge.send({ type: "heartbeat", payload: { seq: message.payload.seq } });
        return;
      case "input":
        this.#emit("input", Object.freeze({ ...message.payload }));
        return;
      case "start":
        if (this.#state !== "ready") return;
        this.#state = "running";
        this.#emit("start");
        return;
      case "pause":
        if (this.#state !== "running") return;
        this.#state = "paused";
        this.#emit("pause");
        return;
      case "resume":
        if (this.#state !== "paused") return;
        this.#state = "running";
        this.#emit("resume");
        return;
      case "welcome":
      case "players": {
        const events = diffPlayers(this.#players, message.payload.players);
        // Update the list first, so that handlers already see it.
        this.#players = freeze(message.payload.players);
        for (const { name, player } of events) this.#emit(name, Object.freeze({ ...player }));
      }
    }
  }

  #checkNotEnded(method: string): void {
    if (this.#state === "ended") throw new Error(`${method}: the game has already ended`);
  }

  #emit<E extends keyof GameEvents>(name: E, ...args: Parameters<GameEvents[E]>): void {
    for (const handler of [...this.#handlers[name]]) {
      (handler as (...values: Parameters<GameEvents[E]>) => void)(...args);
    }
  }
}

/**
 * Opens the link with the console and resolves once the game can start, with the current players.
 * Fails if no console answers in time, for example when the page is opened outside Byoc.
 */
export function connect(options: ConnectOptions = {}): Promise<Game> {
  const bridge = options.bridge ?? createWindowBridge();
  const timeoutMs = options.timeoutMs ?? DEFAULT_CONNECT_TIMEOUT_MS;
  const errorSource =
    options.errorSource !== undefined
      ? options.errorSource
      : !options.bridge && typeof window !== "undefined"
        ? window
        : null;

  return new Promise((resolve, reject) => {
    let game: Game | null = null;

    const timer = setTimeout(() => {
      stop();
      reject(
        new Error(
          `No answer from the Byoc console after ${timeoutMs} ms. ` +
            "Open this game from the console (or its developer mode), not on its own."
        )
      );
    }, timeoutMs);

    const stop = bridge.onMessage((message) => {
      if (game) {
        game.receive(message);
      } else if (message.type === "welcome") {
        clearTimeout(timer);
        const connected = new Game(message.payload.players, bridge);
        game = connected;
        watchErrors(errorSource, (reason) => connected.reportError(reason));
        resolve(connected);
      }
    });

    bridge.send({ type: "hello", payload: { sdkVersion: SDK_VERSION } });
  });
}

/** Reports every uncaught error and unhandled promise rejection of the page. */
function watchErrors(source: ErrorSource | null, report: (reason: unknown) => void): void {
  if (!source) return;
  source.addEventListener("error", (event: Event) => {
    const { error, message } = event as ErrorEvent;
    report(error ?? message);
  });
  source.addEventListener("unhandledrejection", (event: Event) => {
    report((event as PromiseRejectionEvent).reason);
  });
}
