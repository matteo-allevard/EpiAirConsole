import {
  parseFeedback,
  parseLayout,
  type ConsoleToGameMessage,
  type ControllerLayout,
  type Feedback,
  type GamePlayer,
  type PlayerInput,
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
}

/** Who a layout is for: `"all"` the players in the room, one player id, or several. */
export type ControllerTarget = "all" | string | readonly string[];

export interface ConnectOptions {
  /** Where messages go. Defaults to postMessage with the console around the iframe. */
  bridge?: Bridge;
  /** How long to wait for the console before `connect()` fails. Defaults to 10 seconds (ADR 0005 §7). */
  timeoutMs?: number;
}

export const DEFAULT_CONNECT_TIMEOUT_MS = 10_000;

/** `"all"` or the list of player ids of a target; throws for anything else. */
function targetIds(method: string, target: ControllerTarget): "all" | string[] {
  const ids = target === "all" ? "all" : typeof target === "string" ? [target] : [...target];
  if (ids !== "all" && !ids.every((id) => typeof id === "string" && id !== "")) {
    throw new TypeError(`${method}: target must be "all", a player id or a list of player ids`);
  }
  return ids;
}

function freeze(players: readonly GamePlayer[]): readonly Player[] {
  return Object.freeze(players.map((player) => Object.freeze({ ...player })));
}

/** A running game, connected to the console. Get it with `connect()`. */
export class Game {
  #players: readonly Player[];
  readonly #handlers: { [E in keyof GameEvents]: Set<GameEvents[E]> } = {
    playerJoin: new Set(),
    playerLeave: new Set(),
    playerReconnect: new Set(),
    input: new Set(),
  };
  readonly #bridge: Bridge;

  /** @internal Use `connect()`. */
  constructor(players: readonly GamePlayer[], bridge: Bridge) {
    this.#players = freeze(players);
    this.#bridge = bridge;
  }

  /** Everyone in the room, including players whose phone is disconnected (`connected: false`). */
  get players(): readonly Player[] {
    return this.#players;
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
    const ids = targetIds("setController", target);
    const result = parseLayout(layout);
    if (!result.ok) {
      throw new TypeError(`setController: invalid layout\n- ${result.errors.join("\n- ")}`);
    }
    this.#bridge.send({ type: "setController", payload: { target: ids, layout: result.layout } });
  }

  /**
   * Makes the phones of `target` vibrate, and only them (E7-06): `{ vibrate: 200 }` once, or a
   * pattern `{ vibrate: [80, 40, 80] }` (vibrate, pause, vibrate, in milliseconds). Phones that
   * cannot vibrate, such as iPhones, flash the edge of the screen instead; every phone flashes.
   *
   * Throws if the feedback breaks the rules of the SDK reference.
   */
  feedback(target: ControllerTarget, feedback: Feedback): void {
    const ids = targetIds("feedback", target);
    const result = parseFeedback(feedback);
    if (!result.ok) throw new TypeError(`feedback: ${result.error}`);
    this.#bridge.send({ type: "feedback", payload: { target: ids, feedback: result.feedback } });
  }

  /** @internal Called by the bridge with each console message. */
  receive(message: ConsoleToGameMessage): void {
    if (message.type === "input") {
      this.#emit("input", Object.freeze({ ...message.payload }));
      return;
    }
    const events = diffPlayers(this.#players, message.payload.players);
    // Update the list first, so that handlers already see it.
    this.#players = freeze(message.payload.players);
    for (const { name, player } of events) this.#emit(name, Object.freeze({ ...player }));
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
        game = new Game(message.payload.players, bridge);
        resolve(game);
      }
    });

    bridge.send({ type: "hello", payload: { sdkVersion: SDK_VERSION } });
  });
}
