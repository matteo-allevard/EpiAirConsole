import { describe, expect, it, vi } from "vitest";
import { toEnvelope, type GamePlayer } from "@byoc/protocol";
import { GameHost, type GameHostOptions } from "./GameHost";

const alice: GamePlayer = { id: "a", pseudo: "Alice", avatar: "🦊", isHost: true, connected: true };
const bob: GamePlayer = { id: "b", pseudo: "Bob", avatar: "🐸", isHost: false, connected: true };
const hello = toEnvelope({ type: "hello", payload: { sdkVersion: "0.1.0" } });

function setup(overrides: Partial<GameHostOptions> = {}) {
  const gameWindow = { postMessage: vi.fn() };
  const hostWindow = { addEventListener: vi.fn(), removeEventListener: vi.fn() };
  const options: GameHostOptions = {
    hostWindow,
    getGameWindow: () => gameWindow,
    players: [alice],
    onReady: vi.fn(),
    onInvalidMessage: vi.fn(),
    ...overrides,
  };
  const host = new GameHost(options);
  const fromGame = (data: unknown) => host.handleMessage({ data, source: gameWindow as never });
  return { host, options, gameWindow, hostWindow, fromGame };
}

describe("GameHost", () => {
  it("listens to the console window between start and stop", () => {
    const { host, hostWindow } = setup();
    host.start();
    const listener = hostWindow.addEventListener.mock.calls[0]?.[1];
    expect(hostWindow.addEventListener).toHaveBeenCalledWith("message", listener);
    host.stop();
    expect(hostWindow.removeEventListener).toHaveBeenCalledWith("message", listener);
  });

  it("answers hello with the players, inside an envelope sent to any origin", () => {
    const { host, options, gameWindow, fromGame } = setup();
    fromGame(hello);
    expect(gameWindow.postMessage).toHaveBeenCalledWith(
      { byoc: 1, type: "welcome", payload: { players: [alice] } },
      "*"
    );
    expect(host.ready).toBe(true);
    expect(options.onReady).toHaveBeenCalledWith({ sdkVersion: "0.1.0" });
  });

  it("keeps the player list until the game is ready, then sends it in the welcome", () => {
    const { host, gameWindow, fromGame } = setup();
    host.setPlayers([alice, bob]);
    expect(gameWindow.postMessage).not.toHaveBeenCalled();
    fromGame(hello);
    expect(gameWindow.postMessage).toHaveBeenCalledWith(
      expect.objectContaining({ type: "welcome", payload: { players: [alice, bob] } }),
      "*"
    );
  });

  it("sends each new player list once the game is ready", () => {
    const { host, gameWindow, fromGame } = setup();
    fromGame(hello);
    host.setPlayers([alice, bob]);
    expect(gameWindow.postMessage).toHaveBeenLastCalledWith(
      { byoc: 1, type: "players", payload: { players: [alice, bob] } },
      "*"
    );
  });

  it("ignores messages from any other window", () => {
    const { host, gameWindow, options } = setup();
    host.handleMessage({ data: hello, source: {} as never });
    expect(gameWindow.postMessage).not.toHaveBeenCalled();
    expect(options.onInvalidMessage).not.toHaveBeenCalled();
    expect(host.ready).toBe(false);
  });

  it("ignores messages while the iframe is not loaded", () => {
    const { host } = setup({ getGameWindow: () => null });
    host.handleMessage({ data: hello, source: null });
    expect(host.ready).toBe(false);
  });

  it("reports a message that breaks the contract, without stopping the game", () => {
    const { host, options, fromGame } = setup();
    fromGame(hello);
    const data = { byoc: 1, type: "cheat", payload: {} };
    fromGame(data);
    expect(options.onInvalidMessage).toHaveBeenCalledWith(
      'unknown message type from the game: "cheat"',
      data
    );
    expect(host.ready).toBe(true);
  });

  it("welcomes a reloaded game again with the current players", () => {
    const { host, gameWindow, fromGame } = setup();
    fromGame(hello);
    host.setPlayers([bob]);
    fromGame(hello);
    expect(gameWindow.postMessage).toHaveBeenLastCalledWith(
      expect.objectContaining({ type: "welcome", payload: { players: [bob] } }),
      "*"
    );
  });
});
