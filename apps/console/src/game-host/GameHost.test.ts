import { afterEach, describe, expect, it, vi } from "vitest";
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
    onSetController: vi.fn(),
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
    const types = gameWindow.postMessage.mock.calls.map(([message]) => message);
    expect(types.at(-2)).toMatchObject({ type: "welcome", payload: { players: [bob] } });
    expect(types.at(-1)).toMatchObject({ type: "start" });
  });

  it("starts the game right after the welcome", () => {
    const { gameWindow, fromGame } = setup();
    fromGame(hello);
    expect(gameWindow.postMessage.mock.calls.map(([message]) => message.type)).toEqual([
      "welcome",
      "start",
    ]);
  });

  describe("controllers and inputs", () => {
    const layout = {
      id: "main",
      components: [{ type: "button" as const, id: "fire", label: "Fire" }],
    };
    const setController = (target: unknown) =>
      toEnvelope({ type: "setController", payload: { target, layout } } as never);

    it("passes a layout for every player to the console, with their ids", () => {
      const { host, options, fromGame } = setup({ players: [alice, bob] });
      fromGame(hello);
      fromGame(setController("all"));
      expect(options.onSetController).toHaveBeenCalledWith({ playerIds: ["a", "b"], layout });
      host.setPlayers([bob]);
      fromGame(setController("all"));
      expect(options.onSetController).toHaveBeenLastCalledWith({ playerIds: ["b"], layout });
    });

    it("drops and reports the players the console does not know", () => {
      const { options, fromGame } = setup({ players: [alice, bob] });
      fromGame(setController(["b", "ghost"]));
      expect(options.onSetController).toHaveBeenCalledWith({ playerIds: ["b"], layout });
      expect(options.onInvalidMessage).toHaveBeenCalledWith(
        '"setController" message: unknown player "ghost"',
        expect.anything()
      );
      fromGame(setController(["ghost"]));
      expect(options.onSetController).toHaveBeenCalledTimes(1);
    });

    it("reports an invalid layout without passing it on", () => {
      const { options, fromGame } = setup();
      fromGame({
        byoc: 1,
        type: "setController",
        payload: { target: "all", layout: { id: "main", components: [{ type: "button" }] } },
      });
      expect(options.onSetController).not.toHaveBeenCalled();
      expect(options.onInvalidMessage).toHaveBeenCalledWith(
        expect.stringMatching(/^"setController" message: invalid layout: /),
        expect.anything()
      );
    });

    it("sends the game the inputs of its players, once it is ready", () => {
      const { host, gameWindow, fromGame } = setup();
      const input = { playerId: "a", component: "fire", value: { pressed: true } };
      host.sendInput(input);
      expect(gameWindow.postMessage).not.toHaveBeenCalled();
      fromGame(hello);
      host.sendInput(input);
      host.sendInput({ ...input, playerId: "gone" });
      // welcome, start, then the one input of a known player.
      expect(gameWindow.postMessage).toHaveBeenCalledTimes(3);
      expect(gameWindow.postMessage).toHaveBeenLastCalledWith(
        toEnvelope({ type: "input", payload: input }),
        "*"
      );
    });
  });

  describe("lifecycle (E7-05)", () => {
    const fromGameMessage = (type: string, payload: object) =>
      toEnvelope({ type, payload } as never);
    const sentTypes = (gameWindow: { postMessage: ReturnType<typeof vi.fn> }) =>
      gameWindow.postMessage.mock.calls.map(([message]) => message.type);

    it("pauses and resumes the game, and holds the inputs during the pause", () => {
      const { host, gameWindow, fromGame } = setup();
      fromGame(hello);
      host.pause();
      host.pause();
      host.sendInput({ playerId: "a", component: "fire", value: { pressed: true } });
      host.resume();
      expect(sentTypes(gameWindow)).toEqual(["welcome", "start", "pause", "resume"]);
      expect(host.paused).toBe(false);
    });

    it("keeps a pause asked before the game connects, and sends it after start", () => {
      const { host, gameWindow, fromGame } = setup();
      host.pause();
      expect(gameWindow.postMessage).not.toHaveBeenCalled();
      fromGame(hello);
      expect(sentTypes(gameWindow)).toEqual(["welcome", "start", "pause"]);
    });

    it("passes the turn, keeping only players of the room", () => {
      const onTurn = vi.fn();
      const { options, fromGame } = setup({ players: [alice, bob], onTurn });
      fromGame(hello);
      fromGame(fromGameMessage("setTurn", { playerIds: ["b", "ghost"] }));
      expect(onTurn).toHaveBeenCalledWith(["b"]);
      expect(options.onInvalidMessage).toHaveBeenCalledWith(
        '"setTurn" message: unknown player "ghost"',
        expect.anything()
      );
      fromGame(fromGameMessage("setTurn", { playerIds: [] }));
      expect(onTurn).toHaveBeenLastCalledWith([]);
    });

    it("merges the scores and passes every known score", () => {
      const onScores = vi.fn();
      const { fromGame } = setup({ players: [alice, bob], onScores });
      fromGame(hello);
      fromGame(fromGameMessage("setScores", { scores: { a: 10 } }));
      fromGame(fromGameMessage("setScores", { scores: { b: 5, a: 12 } }));
      expect(onScores).toHaveBeenLastCalledWith({ a: 12, b: 5 });
    });

    it("passes an achievement of a player of the room only", () => {
      const onAchievement = vi.fn();
      const { fromGame } = setup({ onAchievement });
      fromGame(hello);
      fromGame(fromGameMessage("achievement", { playerId: "a", id: "first", title: "First!" }));
      fromGame(fromGameMessage("achievement", { playerId: "ghost", id: "first" }));
      expect(onAchievement).toHaveBeenCalledTimes(1);
      expect(onAchievement).toHaveBeenCalledWith({ playerId: "a", id: "first", title: "First!" });
    });

    it("ends once, with the ranking and every score, then ignores the game", () => {
      const onEnd = vi.fn();
      const onScores = vi.fn();
      const { fromGame } = setup({ players: [alice, bob], onEnd, onScores });
      fromGame(hello);
      fromGame(fromGameMessage("setScores", { scores: { a: 3 } }));
      fromGame(fromGameMessage("end", { ranking: ["b", "ghost", "a"], scores: { b: 7 } }));
      expect(onEnd).toHaveBeenCalledWith({ ranking: ["b", "a"], scores: { a: 3, b: 7 } });
      fromGame(fromGameMessage("setScores", { scores: { a: 99 } }));
      fromGame(fromGameMessage("end", { ranking: ["a"] }));
      expect(onEnd).toHaveBeenCalledTimes(1);
      expect(onScores).toHaveBeenCalledTimes(1);
    });
  });

  describe("health (E7-07)", () => {
    afterEach(() => {
      vi.useRealTimers();
    });

    it("unloads a game that does not call connect() in time", () => {
      vi.useFakeTimers();
      const onCrash = vi.fn();
      const { host } = setup({ onCrash });
      host.start();
      vi.advanceTimersByTime(9_999);
      expect(onCrash).not.toHaveBeenCalled();
      vi.advanceTimersByTime(1);
      expect(onCrash).toHaveBeenCalledWith({
        reason: "timeout",
        message: "The game did not call connect() within 10 s.",
      });
    });

    it("sends a heartbeat every second and keeps a game that answers", () => {
      vi.useFakeTimers();
      const onCrash = vi.fn();
      const { host, gameWindow, fromGame } = setup({ onCrash });
      host.start();
      fromGame(hello);
      for (let seq = 1; seq <= 10; seq++) {
        vi.advanceTimersByTime(1_000);
        expect(gameWindow.postMessage).toHaveBeenLastCalledWith(
          { byoc: 1, type: "heartbeat", payload: { seq } },
          "*"
        );
        fromGame(toEnvelope({ type: "heartbeat", payload: { seq } }));
      }
      expect(onCrash).not.toHaveBeenCalled();
    });

    it("unloads a game that misses three heartbeats in a row, once", () => {
      vi.useFakeTimers();
      const onCrash = vi.fn();
      const { host, fromGame } = setup({ onCrash });
      host.start();
      fromGame(hello);
      vi.advanceTimersByTime(3_000);
      expect(onCrash).not.toHaveBeenCalled();
      vi.advanceTimersByTime(1_000);
      expect(onCrash).toHaveBeenCalledWith({
        reason: "unresponsive",
        message: "The game missed 3 heartbeats in a row.",
      });
      vi.advanceTimersByTime(10_000);
      expect(onCrash).toHaveBeenCalledTimes(1);
    });

    it("unloads a game that reports an uncaught error", () => {
      const onCrash = vi.fn();
      const { fromGame } = setup({ onCrash });
      fromGame(hello);
      fromGame(toEnvelope({ type: "error", payload: { message: "TypeError: boom" } }));
      expect(onCrash).toHaveBeenCalledWith({ reason: "error", message: "TypeError: boom" });
    });

    it("stops every clock when the host stops", () => {
      vi.useFakeTimers();
      const onCrash = vi.fn();
      const { host, fromGame } = setup({ onCrash });
      host.start();
      fromGame(hello);
      host.stop();
      vi.advanceTimersByTime(60_000);
      expect(onCrash).not.toHaveBeenCalled();
    });
  });
});
