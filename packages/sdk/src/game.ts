import type { ConsoleToGameMessage, GamePlayer } from "@byoc/protocol";
import { createWindowBridge, type Bridge } from "./bridge";
import { diffPlayers, type PlayerEventName } from "./players";
import { SDK_VERSION } from "./version";

export type Player = Readonly<GamePlayer>;

export interface GameEvents {
  playerJoin: (player: Player) => void;
  playerLeave: (player: Player) => void;
  playerReconnect: (player: Player) => void;
}

export interface ConnectOptions {
  /** Where messages go. Defaults to postMessage with the console around the iframe. */
  bridge?: Bridge;
  /** How long to wait for the console before `connect()` fails. Defaults to 10 seconds (ADR 0005 §7). */
  timeoutMs?: number;
}

export const DEFAULT_CONNECT_TIMEOUT_MS = 10_000;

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
  };

  /** @internal Use `connect()`. */
  constructor(players: readonly GamePlayer[]) {
    this.#players = freeze(players);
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

  /** @internal Called by the bridge with each console message. */
  receive(message: ConsoleToGameMessage): void {
    const events = diffPlayers(this.#players, message.payload.players);
    // Update the list first, so that handlers already see it.
    this.#players = freeze(message.payload.players);
    for (const { name, player } of events) this.#emit(name, Object.freeze({ ...player }));
  }

  #emit(name: PlayerEventName, player: Player): void {
    for (const handler of [...this.#handlers[name]]) handler(player);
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
        game = new Game(message.payload.players);
        resolve(game);
      }
    });

    bridge.send({ type: "hello", payload: { sdkVersion: SDK_VERSION } });
  });
}
