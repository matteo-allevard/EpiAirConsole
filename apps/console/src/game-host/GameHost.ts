import {
  parseGameMessage,
  toEnvelope,
  type ConsoleToGameMessage,
  type ControllerLayout,
  type FeedbackSpec,
  type GamePlayer,
  type PlayerInput,
} from "@byoc/protocol";

/** The parts of `window` the host listens on, so that tests can pass a fake one. */
export type HostWindow = Pick<Window, "addEventListener" | "removeEventListener">;

/** The game iframe's window: the only one the host talks to. */
export type GameWindow = Pick<Window, "postMessage">;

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
}

/**
 * Console side of the link with a game: answers its `hello`, then keeps its player list up to date.
 * Only messages whose source is the game's iframe are read (ADR 0005 §8).
 */
export class GameHost {
  #players: readonly GamePlayer[];
  #ready = false;
  readonly #options: GameHostOptions;
  readonly #listener = (event: MessageEvent) => this.handleMessage(event);

  constructor(options: GameHostOptions) {
    this.#options = options;
    this.#players = options.players;
  }

  get ready(): boolean {
    return this.#ready;
  }

  start(): void {
    this.#options.hostWindow.addEventListener("message", this.#listener);
  }

  stop(): void {
    this.#options.hostWindow.removeEventListener("message", this.#listener);
  }

  /** Sends the new player list to the game, once it is connected. */
  setPlayers(players: readonly GamePlayer[]): void {
    this.#players = players;
    if (this.#ready) this.#send({ type: "players", payload: { players: [...players] } });
  }

  /** Passes one player's input, already checked by the server, to the game. */
  sendInput(input: PlayerInput): void {
    // An input may arrive just after its player left the room: the game no longer knows them.
    if (!this.#ready || !this.#players.some((player) => player.id === input.playerId)) return;
    this.#send({ type: "input", payload: input });
  }

  handleMessage(event: Pick<MessageEvent, "data" | "source">): void {
    const gameWindow = this.#options.getGameWindow();
    // Anything not sent by the game's own iframe is none of the host's business.
    if (!gameWindow || event.source !== gameWindow) return;

    const result = parseGameMessage(event.data);
    if (!result.ok) {
      this.#options.onInvalidMessage?.(result.error, event.data);
      return;
    }

    const { message } = result;
    switch (message.type) {
      case "hello":
        // A reloaded game says hello again: it gets the current list again.
        this.#ready = true;
        this.#send({ type: "welcome", payload: { players: [...this.#players] } });
        this.#options.onReady?.({ sdkVersion: message.payload.sdkVersion });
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

  #send(message: ConsoleToGameMessage): void {
    // The iframe's origin is "null" (no allow-same-origin): "*" is the only possible target.
    // Never send anything the game should not see: no session token, no other room's data.
    this.#options.getGameWindow()?.postMessage(toEnvelope(message), "*");
  }
}
