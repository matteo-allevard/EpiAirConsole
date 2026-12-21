import { afterEach, describe, expect, it, vi } from "vitest";
import type { GamePlayer } from "@byoc/protocol";
import { connect, DEFAULT_CONNECT_TIMEOUT_MS } from "./game";
import { createTestBridge } from "./test-bridge";
import { SDK_VERSION } from "./version";
import pkg from "../package.json";

const alice: GamePlayer = { id: "a", pseudo: "Alice", avatar: "🦊", isHost: true, connected: true };
const bob: GamePlayer = { id: "b", pseudo: "Bob", avatar: "🐸", isHost: false, connected: true };

async function connected(players: GamePlayer[] = [alice]) {
  const consoleSide = createTestBridge();
  const pending = connect({ bridge: consoleSide.bridge });
  consoleSide.welcome(players);
  return { consoleSide, game: await pending };
}

afterEach(() => {
  vi.useRealTimers();
});

describe("connect", () => {
  it("says hello to the console with the SDK version", () => {
    const consoleSide = createTestBridge();
    void connect({ bridge: consoleSide.bridge });
    expect(consoleSide.sent).toEqual([{ type: "hello", payload: { sdkVersion: SDK_VERSION } }]);
  });

  it("sends the version written in package.json", () => {
    expect(SDK_VERSION).toBe(pkg.version);
  });

  it("resolves with the players of the welcome message", async () => {
    const { game } = await connected([alice, bob]);
    expect(game.players).toEqual([alice, bob]);
  });

  it("ignores a player list that comes before the welcome", async () => {
    const consoleSide = createTestBridge();
    const pending = connect({ bridge: consoleSide.bridge });
    consoleSide.players([bob]);
    consoleSide.welcome([alice]);
    expect((await pending).players).toEqual([alice]);
  });

  it("fails with a clear message when no console answers", async () => {
    vi.useFakeTimers();
    const consoleSide = createTestBridge();
    const pending = connect({ bridge: consoleSide.bridge });
    vi.advanceTimersByTime(DEFAULT_CONNECT_TIMEOUT_MS);
    await expect(pending).rejects.toThrow(/No answer from the Byoc console after 10000 ms/);
    expect(consoleSide.listeners()).toBe(0);
  });

  it("accepts another timeout", async () => {
    vi.useFakeTimers();
    const consoleSide = createTestBridge();
    const pending = connect({ bridge: consoleSide.bridge, timeoutMs: 50 });
    vi.advanceTimersByTime(50);
    await expect(pending).rejects.toThrow(/after 50 ms/);
  });
});

describe("game.players", () => {
  it("cannot be changed by the game", async () => {
    const { game } = await connected();
    expect(Object.isFrozen(game.players)).toBe(true);
    expect(Object.isFrozen(game.players[0])).toBe(true);
  });

  it("follows each new player list", async () => {
    const { consoleSide, game } = await connected();
    consoleSide.players([alice, bob]);
    expect(game.players).toEqual([alice, bob]);
  });
});

describe("player events", () => {
  it("announces a player who joins, with the list already updated", async () => {
    const { consoleSide, game } = await connected();
    const seen: unknown[] = [];
    game.on("playerJoin", (player) => seen.push([player, game.players.length]));
    consoleSide.players([alice, bob]);
    expect(seen).toEqual([[bob, 2]]);
  });

  it("announces a player who leaves", async () => {
    const { consoleSide, game } = await connected([alice, bob]);
    const onLeave = vi.fn();
    game.on("playerLeave", onLeave);
    consoleSide.players([alice]);
    expect(onLeave).toHaveBeenCalledWith({ ...bob, connected: false });
  });

  it("announces a player who loses the connection, then comes back", async () => {
    const { consoleSide, game } = await connected([alice, bob]);
    const onLeave = vi.fn();
    const onReconnect = vi.fn();
    game.on("playerLeave", onLeave);
    game.on("playerReconnect", onReconnect);

    consoleSide.players([alice, { ...bob, connected: false }]);
    expect(onLeave).toHaveBeenCalledWith({ ...bob, connected: false });
    expect(game.players).toHaveLength(2);

    consoleSide.players([alice, bob]);
    expect(onReconnect).toHaveBeenCalledWith(bob);
  });

  it("announces again a disconnected player who leaves the room, with the seat freed", async () => {
    const { consoleSide, game } = await connected([alice, { ...bob, connected: false }]);
    const seen: unknown[] = [];
    game.on("playerLeave", (player) => seen.push([player.id, game.players.length]));
    consoleSide.players([alice]);
    expect(seen).toEqual([["b", 1]]);
  });

  it("stops calling a handler once removed", async () => {
    const { consoleSide, game } = await connected();
    const onJoin = vi.fn();
    const off = game.on("playerJoin", onJoin);
    off();
    consoleSide.players([alice, bob]);
    expect(onJoin).not.toHaveBeenCalled();
  });

  it("calls every handler of an event", async () => {
    const { consoleSide, game } = await connected();
    const first = vi.fn();
    const second = vi.fn();
    game.on("playerJoin", first);
    game.on("playerJoin", second);
    consoleSide.players([alice, bob]);
    expect(first).toHaveBeenCalledOnce();
    expect(second).toHaveBeenCalledOnce();
  });

  it("treats a second welcome as a new player list", async () => {
    const { consoleSide, game } = await connected();
    const onJoin = vi.fn();
    game.on("playerJoin", onJoin);
    consoleSide.welcome([alice, bob]);
    expect(onJoin).toHaveBeenCalledWith(bob);
  });
});

describe("game.setController", () => {
  const layout = {
    id: "main",
    components: [{ type: "button" as const, id: "fire", label: "Fire" }],
  };

  it("sends the layout for every player, one player or several", async () => {
    const { consoleSide, game } = await connected([alice, bob]);
    game.setController("all", layout);
    game.setController("a", layout);
    game.setController(["a", "b"], layout);
    expect(consoleSide.sent.slice(1)).toEqual([
      { type: "setController", payload: { target: "all", layout } },
      { type: "setController", payload: { target: ["a"], layout } },
      { type: "setController", payload: { target: ["a", "b"], layout } },
    ]);
  });

  it("throws with every problem of an invalid layout, and sends nothing", async () => {
    const { consoleSide, game } = await connected();
    const invalid = {
      id: "main",
      components: [{ type: "button", id: "fire" }, { type: "laser" }],
    };
    expect(() => game.setController("all", invalid as never)).toThrow(
      /^setController: invalid layout\n- components\[0\] \(button "fire"\): label must be .*\n- components\[1\] \(laser\): unknown type/
    );
    expect(() => game.setController("", layout)).toThrow(/target must be "all"/);
    expect(() => game.setController(["a", 3] as never, layout)).toThrow(/target must be "all"/);
    expect(consoleSide.sent).toHaveLength(1);
  });
});

describe("input events", () => {
  it("passes each input to the handlers, unchangeable", async () => {
    const { consoleSide, game } = await connected();
    const received: unknown[] = [];
    game.on("input", (input) => {
      received.push(input);
      expect(Object.isFrozen(input)).toBe(true);
    });
    consoleSide.input({ playerId: "a", component: "fire", value: { pressed: true } });
    consoleSide.input({ playerId: "a", component: "move", value: { x: 0.5, y: -1 } });
    expect(received).toEqual([
      { playerId: "a", component: "fire", value: { pressed: true } },
      { playerId: "a", component: "move", value: { x: 0.5, y: -1 } },
    ]);
  });

  it("does not change the player list", async () => {
    const { consoleSide, game } = await connected();
    const joins = vi.fn();
    game.on("playerJoin", joins);
    consoleSide.input({ playerId: "a", component: "fire", value: { pressed: false } });
    expect(game.players).toEqual([alice]);
    expect(joins).not.toHaveBeenCalled();
  });
});

describe("lifecycle (E7-05)", () => {
  it("goes from ready to running, paused and back, with one event each", async () => {
    const { consoleSide, game } = await connected();
    const events: string[] = [];
    game.on("start", () => events.push(`start:${game.state}`));
    game.on("pause", () => events.push(`pause:${game.state}`));
    game.on("resume", () => events.push(`resume:${game.state}`));
    expect(game.state).toBe("ready");
    consoleSide.resume();
    consoleSide.start();
    consoleSide.start();
    consoleSide.pause();
    consoleSide.pause();
    consoleSide.resume();
    expect(events).toEqual(["start:running", "pause:paused", "resume:running"]);
  });

  it("answers every heartbeat on its own, with the same number", async () => {
    const { consoleSide } = await connected();
    consoleSide.heartbeat(1);
    consoleSide.heartbeat(2);
    expect(consoleSide.sent.slice(-2)).toEqual([
      { type: "heartbeat", payload: { seq: 1 } },
      { type: "heartbeat", payload: { seq: 2 } },
    ]);
  });

  it("sends the turn, with each player once, and every player for all", async () => {
    const { consoleSide, game } = await connected([alice, bob]);
    game.setTurn("a");
    game.setTurn(["b", "b"]);
    game.setTurn("all");
    game.setTurn([]);
    expect(consoleSide.sent.slice(-4).map((message) => message.payload)).toEqual([
      { playerIds: ["a"] },
      { playerIds: ["b"] },
      { playerIds: ["a", "b"] },
      { playerIds: [] },
    ]);
  });

  it("sends scores and refuses a score that is not a finite number", async () => {
    const { consoleSide, game } = await connected();
    game.setScores({ a: 12 });
    expect(consoleSide.sent.at(-1)).toEqual({ type: "setScores", payload: { scores: { a: 12 } } });
    expect(() => game.setScores({ a: Number.NaN })).toThrow(/score of "a" must be a finite number/);
    expect(() => game.setScores(null as never)).toThrow(/scores must be an object/);
  });

  it("sends an achievement, titled with its id by default", async () => {
    const { consoleSide, game } = await connected();
    game.unlockAchievement("a", "first-blood");
    game.unlockAchievement("a", "survivor", " Last one standing ");
    expect(consoleSide.sent.slice(-2).map((message) => message.payload)).toEqual([
      { playerId: "a", id: "first-blood", title: "first-blood" },
      { playerId: "a", id: "survivor", title: "Last one standing" },
    ]);
    expect(() => game.unlockAchievement("", "x")).toThrow(/playerId/);
    expect(() => game.unlockAchievement("a", "x".repeat(41))).toThrow(/1 to 40 characters/);
  });

  it("ends once with the ranking, then refuses every lifecycle call", async () => {
    const { consoleSide, game } = await connected([alice, bob]);
    expect(() => game.end({ ranking: ["a", "a"] })).toThrow(/same player twice/);
    expect(() => game.end({ ranking: "a" as never })).toThrow(/list of player ids/);
    game.end({ ranking: ["b", "a"], scores: { b: 3 } });
    expect(game.state).toBe("ended");
    expect(consoleSide.sent.at(-1)).toEqual({
      type: "end",
      payload: { ranking: ["b", "a"], scores: { b: 3 } },
    });
    expect(() => game.end({ ranking: [] })).toThrow(/already ended/);
    expect(() => game.setScores({ a: 1 })).toThrow(/already ended/);
    expect(() => game.setTurn("a")).toThrow(/already ended/);
  });
});

describe("uncaught errors (E7-07)", () => {
  function errorSource() {
    const listeners = new Map<string, (event: Event) => void>();
    return {
      source: {
        addEventListener: vi.fn((type: string, listener: (event: Event) => void) => {
          listeners.set(type, listener);
        }),
        removeEventListener: vi.fn(),
      },
      fire: (type: string, event: object) => listeners.get(type)?.(event as Event),
    };
  }

  it("reports uncaught errors and rejected promises to the console once connected", async () => {
    const errors = errorSource();
    const consoleSide = createTestBridge();
    const pending = connect({ bridge: consoleSide.bridge, errorSource: errors.source as never });
    expect(errors.source.addEventListener).not.toHaveBeenCalled();
    consoleSide.welcome([alice]);
    await pending;
    errors.fire("error", { error: undefined, message: "Script error." });
    errors.fire("unhandledrejection", { reason: "lost" });
    expect(consoleSide.sent.slice(-2)).toEqual([
      { type: "error", payload: { message: "Script error." } },
      { type: "error", payload: { message: "lost" } },
    ]);
  });

  it("sends the stack of an Error", async () => {
    const errors = errorSource();
    const consoleSide = createTestBridge();
    const pending = connect({ bridge: consoleSide.bridge, errorSource: errors.source as never });
    consoleSide.welcome([alice]);
    await pending;
    const error = new TypeError("boom");
    errors.fire("error", { error });
    expect(consoleSide.sent.at(-1)).toMatchObject({
      type: "error",
      payload: { message: expect.stringContaining("TypeError: boom") },
    });
  });

  it("watches nothing with a custom bridge, unless asked", async () => {
    const { consoleSide } = await connected();
    expect(consoleSide.sent.some((message) => message.type === "error")).toBe(false);
  });
});
