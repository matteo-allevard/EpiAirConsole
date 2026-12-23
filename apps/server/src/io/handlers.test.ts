import { describe, it, expect, vi, beforeEach } from "vitest";
import type { Server, Socket } from "socket.io";
import type { RoomManager } from "../rooms/manager";
import { EVENTS } from "@byoc/protocol";
import { ControllerStore } from "../games/controllers";
import { acceptInput, cleanResults, gameOverFor, registerHandlers } from "./handlers";

type Handler = (...args: unknown[]) => void;

const fireLayout = {
  id: "main",
  components: [{ type: "button" as const, id: "fire", label: "Fire" }],
};
const emptyLayout = { id: "empty", components: [] };

function createHarness(controllers = new ControllerStore()) {
  const handlers = new Map<string, Handler>();
  let connectionHandler: ((socket: Socket) => void) | undefined;

  const emit = vi.fn();

  const socket = {
    data: {},
    on: vi.fn((event: string, handler: Handler) => {
      handlers.set(event, handler);
    }),
    emit: vi.fn(),
    join: vi.fn(),
  };

  const io = {
    on: vi.fn((event: string, handler: (socket: Socket) => void) => {
      if (event === "connection") connectionHandler = handler;
    }),
    to: vi.fn(() => ({ emit })),
  };

  const manager = {
    addPlayer: vi.fn(),
    get: vi.fn(),
    startGame: vi.fn(),
    stopGame: vi.fn(),
    setGameStatus: vi.fn(),
    removePlayer: vi.fn(),
  };

  registerHandlers(io as unknown as Server, manager as unknown as RoomManager, controllers);
  connectionHandler!(socket as unknown as Socket);

  /** What was emitted to one channel: each `io.to(channel)` is followed by one `emit`. */
  const sentTo = (channel: string) =>
    io.to.mock.calls.flatMap((call, index) =>
      (call as unknown[])[0] === channel ? [emit.mock.calls[index]] : []
    );

  return { handlers, socket, io, manager, emit, controllers, sentTo };
}

describe("registerHandlers", () => {
  let harness: ReturnType<typeof createHarness>;

  beforeEach(() => {
    harness = createHarness();
  });

  it("registers a connection handler and all socket events", () => {
    expect(harness.io.on).toHaveBeenCalledWith("connection", expect.any(Function));

    expect(harness.handlers.has(EVENTS.PLAYER_JOIN)).toBe(true);
    expect(harness.handlers.has(EVENTS.CONSOLE_SUBSCRIBE)).toBe(true);
    expect(harness.handlers.has(EVENTS.GAME_START)).toBe(true);
    expect(harness.handlers.has(EVENTS.GAME_STOP)).toBe(true);
    expect(harness.handlers.has(EVENTS.PLAYER_INPUT)).toBe(true);
    expect(harness.handlers.has(EVENTS.CONTROLLER_SET)).toBe(true);
    expect(harness.handlers.has(EVENTS.FEEDBACK_SET)).toBe(true);
    expect(harness.handlers.has(EVENTS.PING)).toBe(true);
    expect(harness.handlers.has("disconnect")).toBe(true);
  });

  describe("PLAYER_JOIN", () => {
    it("registers a player and broadcasts the room state", () => {
      const room = { code: "ABCD", game: null };
      harness.manager.addPlayer.mockReturnValue({
        player: { id: "player-1" },
        isHost: true,
      });
      harness.manager.get.mockReturnValue(room);

      const ack = vi.fn();

      harness.handlers.get(EVENTS.PLAYER_JOIN)!(
        {
          code: "abcd",
          pseudo: "Alice",
          avatar: "avatar-1",
        },
        ack
      );

      expect(harness.manager.addPlayer).toHaveBeenCalledWith("abcd", "Alice", "avatar-1");
      expect(harness.socket.data).toEqual({
        role: "player",
        code: "ABCD",
        playerId: "player-1",
      });
      expect(harness.io.to).toHaveBeenCalledWith("console:ABCD");
      expect(harness.emit).toHaveBeenCalledWith(EVENTS.ROOM_STATE, room);
      expect(ack).toHaveBeenCalledWith({
        ok: true,
        playerId: "player-1",
        isHost: true,
      });
    });

    it("gives the game's first layout, the pause and the turn to a player who joins during it", () => {
      const game = { name: "demo", layout: fireLayout, paused: true, turn: ["player-1"] };
      const room = { code: "ABCD", game };

      harness.manager.addPlayer.mockReturnValue({
        player: { id: "player-1" },
        isHost: false,
      });
      harness.manager.get.mockReturnValue(room);

      harness.handlers.get(EVENTS.PLAYER_JOIN)!(
        {
          code: "abcd",
          pseudo: "Bob",
          avatar: "avatar-2",
        },
        vi.fn()
      );

      expect(harness.socket.join).toHaveBeenCalledWith("player:ABCD:player-1");
      expect(harness.io.to).toHaveBeenCalledWith("player:ABCD:player-1");
      expect(harness.emit).toHaveBeenCalledWith(EVENTS.CONTROLLER_LAYOUT, fireLayout);
      expect(harness.controllers.get("ABCD", "player-1")).toBe(fireLayout);
      expect(harness.sentTo("player:ABCD:player-1")).toContainEqual([
        EVENTS.PLAYER_STATUS,
        { paused: true, yourTurn: true },
      ]);
    });

    it("refuses a second join on the same connection", () => {
      Object.assign(harness.socket.data, { role: "player", code: "ABCD", playerId: "player-1" });
      const ack = vi.fn();

      harness.handlers.get(EVENTS.PLAYER_JOIN)!(
        { code: "ABCD", pseudo: "Alice", avatar: "a" },
        ack
      );

      expect(harness.manager.addPlayer).not.toHaveBeenCalled();
      expect(ack).toHaveBeenCalledWith({
        ok: false,
        error: "This device has already joined the room",
      });
    });

    it("returns the error when adding a player throws", () => {
      harness.manager.addPlayer.mockImplementation(() => {
        throw new Error("Room full");
      });

      const ack = vi.fn();

      harness.handlers.get(EVENTS.PLAYER_JOIN)!(
        {
          code: "ABCD",
          pseudo: "Alice",
          avatar: "avatar-1",
        },
        ack
      );

      expect(ack).toHaveBeenCalledWith({
        ok: false,
        error: "Room full",
      });
    });

    it("returns an unknown error for non-Error exceptions", () => {
      harness.manager.addPlayer.mockImplementation(() => {
        throw "unexpected";
      });

      const ack = vi.fn();

      harness.handlers.get(EVENTS.PLAYER_JOIN)!(
        {
          code: "ABCD",
          pseudo: "Alice",
          avatar: "avatar-1",
        },
        ack
      );

      expect(ack).toHaveBeenCalledWith({
        ok: false,
        error: "Unknown error",
      });
    });
  });

  describe("CONSOLE_SUBSCRIBE", () => {
    it("returns an error when the room does not exist", () => {
      harness.manager.get.mockReturnValue(undefined);

      const ack = vi.fn();

      harness.handlers.get(EVENTS.CONSOLE_SUBSCRIBE)!(
        {
          code: "ABCD",
        },
        ack
      );

      expect(ack).toHaveBeenCalledWith({
        ok: false,
        error: "Room not found",
      });
      expect(harness.socket.join).not.toHaveBeenCalled();
    });

    it("subscribes the console to an existing room", () => {
      const room = { code: "ABCD" };
      harness.manager.get.mockReturnValue(room);

      const ack = vi.fn();

      harness.handlers.get(EVENTS.CONSOLE_SUBSCRIBE)!(
        {
          code: "ABCD",
        },
        ack
      );

      expect(harness.socket.data).toEqual({
        role: "console",
        code: "ABCD",
      });
      expect(harness.socket.join).toHaveBeenCalledWith("console:ABCD");
      expect(ack).toHaveBeenCalledWith({ ok: true, room });
    });
  });

  describe("GAME_START", () => {
    it("starts the game and broadcasts the new state", () => {
      const room = {
        code: "ABCD",
        game: { id: "game-1" },
        players: [{ id: "p1" }],
      };

      harness.manager.startGame.mockReturnValue(room);

      harness.handlers.get(EVENTS.GAME_START)!({
        code: "ABCD",
        name: "Test game",
        layout: emptyLayout,
      });

      expect(harness.manager.startGame).toHaveBeenCalledWith("ABCD", "Test game", emptyLayout);
      expect(harness.io.to).toHaveBeenCalledWith("console:ABCD");
      expect(harness.emit).toHaveBeenCalledWith(EVENTS.ROOM_STATE, room);
      expect(harness.emit).toHaveBeenCalledWith(EVENTS.GAME_STARTED, room.game);
      expect(harness.io.to).toHaveBeenCalledWith("player:ABCD:p1");
      expect(harness.emit).toHaveBeenCalledWith(EVENTS.CONTROLLER_LAYOUT, emptyLayout);
    });

    it("does not start a game whose layout is invalid, and logs why", () => {
      const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

      harness.handlers.get(EVENTS.GAME_START)!({
        code: "ABCD",
        name: "Test game",
        layout: { components: [{ type: "button" }] },
      });

      expect(harness.manager.startGame).not.toHaveBeenCalled();
      expect(warn).toHaveBeenCalledWith(
        '[server] game "Test game" rejected: invalid layout',
        expect.arrayContaining([expect.stringMatching(/^components\[0\] \(button\)/)])
      );
      warn.mockRestore();
    });

    it("ignores errors when starting a game", () => {
      harness.manager.startGame.mockImplementation(() => {
        throw new Error("Cannot start game");
      });

      expect(() => {
        harness.handlers.get(EVENTS.GAME_START)!({
          code: "ABCD",
          name: "Test game",
          layout: emptyLayout,
        });
      }).not.toThrow();
    });
  });

  describe("GAME_STOP", () => {
    it("stops the game and broadcasts the new state", () => {
      const room = { code: "ABCD" };
      harness.manager.stopGame.mockReturnValue(room);

      harness.handlers.get(EVENTS.GAME_STOP)!({ code: "ABCD" });

      expect(harness.manager.stopGame).toHaveBeenCalledWith("ABCD");
      expect(harness.io.to).toHaveBeenCalledWith("console:ABCD");
      expect(harness.emit).toHaveBeenCalledWith(EVENTS.ROOM_STATE, room);
      expect(harness.emit).toHaveBeenCalledWith(EVENTS.GAME_STOPPED);
    });

    it("sends every phone that had a layout back to the waiting screen", () => {
      harness.controllers.set("ABCD", ["p1"], fireLayout);
      harness.manager.stopGame.mockReturnValue({ code: "ABCD" });

      harness.handlers.get(EVENTS.GAME_STOP)!({ code: "ABCD" });

      expect(harness.io.to).toHaveBeenCalledWith("player:ABCD:p1");
      expect(harness.emit).toHaveBeenCalledWith(EVENTS.CONTROLLER_LAYOUT, null);
      expect(harness.controllers.get("ABCD", "p1")).toBeUndefined();
    });

    it("tells every phone of the room why the game stopped", () => {
      harness.manager.stopGame.mockReturnValue({ code: "ABCD", players: [{ id: "p1" }] });

      harness.handlers.get(EVENTS.GAME_STOP)!({ code: "ABCD", reason: "crashed" });
      harness.handlers.get(EVENTS.GAME_STOP)!({ code: "ABCD", reason: "anything" });

      expect(harness.sentTo("player:ABCD:p1")).toEqual([
        [EVENTS.PLAYER_GAME_OVER, { reason: "crashed", rank: null, ranked: 0, score: null }],
        [EVENTS.PLAYER_GAME_OVER, { reason: "stopped", rank: null, ranked: 0, score: null }],
      ]);
    });

    it("ignores errors when stopping a game", () => {
      harness.manager.stopGame.mockImplementation(() => {
        throw new Error("No active game");
      });

      expect(() => {
        harness.handlers.get(EVENTS.GAME_STOP)!({ code: "ABCD" });
      }).not.toThrow();
    });
  });

  describe("GAME_STATUS", () => {
    const players = [{ id: "p1" }, { id: "p2" }];

    it("stores the pause and the turn, and tells each phone its own status", () => {
      Object.assign(harness.socket.data, { role: "console", code: "ABCD" });
      harness.manager.get.mockReturnValue({ code: "ABCD", players, game: { name: "g" } });
      harness.manager.setGameStatus.mockReturnValue({
        code: "ABCD",
        players,
        game: { name: "g", paused: false, turn: ["p2"] },
      });

      harness.handlers.get(EVENTS.GAME_STATUS)!({ paused: false, turn: ["p2", 3] });

      expect(harness.manager.setGameStatus).toHaveBeenCalledWith("ABCD", {
        paused: false,
        turn: ["p2"],
      });
      expect(harness.sentTo("player:ABCD:p1")).toEqual([
        [EVENTS.PLAYER_STATUS, { paused: false, yourTurn: false }],
      ]);
      expect(harness.sentTo("player:ABCD:p2")).toEqual([
        [EVENTS.PLAYER_STATUS, { paused: false, yourTurn: true }],
      ]);
    });

    it("ignores a socket that is not the console, a room without a game and a bad payload", () => {
      harness.manager.get.mockReturnValue({ code: "ABCD", players, game: null });
      harness.handlers.get(EVENTS.GAME_STATUS)!({ paused: true, turn: [] });
      Object.assign(harness.socket.data, { role: "console", code: "ABCD" });
      harness.handlers.get(EVENTS.GAME_STATUS)!({ paused: true, turn: [] });
      harness.manager.get.mockReturnValue({ code: "ABCD", players, game: { name: "g" } });
      harness.handlers.get(EVENTS.GAME_STATUS)!({ paused: "yes", turn: [] });
      harness.handlers.get(EVENTS.GAME_STATUS)!(undefined);

      expect(harness.manager.setGameStatus).not.toHaveBeenCalled();
    });
  });

  describe("GAME_END", () => {
    const players = [{ id: "p1" }, { id: "p2" }, { id: "p3" }];

    it("stops the game and tells each phone its place and score", () => {
      Object.assign(harness.socket.data, { role: "console", code: "ABCD" });
      harness.manager.get.mockReturnValue({ code: "ABCD", players, game: { name: "g" } });
      harness.manager.stopGame.mockReturnValue({ code: "ABCD", players, game: null });

      harness.handlers.get(EVENTS.GAME_END)!({
        results: { gameId: "g", ranking: ["p2", "p1"], scores: { p2: 30, p1: 10 } },
      });

      expect(harness.manager.stopGame).toHaveBeenCalledWith("ABCD");
      expect(harness.emit).toHaveBeenCalledWith(EVENTS.GAME_STOPPED);
      expect(harness.sentTo("player:ABCD:p2")).toEqual([
        [EVENTS.PLAYER_GAME_OVER, { reason: "ended", rank: 1, ranked: 2, score: 30 }],
      ]);
      expect(harness.sentTo("player:ABCD:p3")).toEqual([
        [EVENTS.PLAYER_GAME_OVER, { reason: "ended", rank: null, ranked: 2, score: null }],
      ]);
    });

    it("ignores a socket that is not the console, no game and results it cannot read", () => {
      harness.manager.get.mockReturnValue({ code: "ABCD", players, game: { name: "g" } });
      harness.handlers.get(EVENTS.GAME_END)!({ results: { gameId: "g", ranking: [] } });
      Object.assign(harness.socket.data, { role: "console", code: "ABCD" });
      harness.handlers.get(EVENTS.GAME_END)!({ results: { ranking: [] } });
      harness.handlers.get(EVENTS.GAME_END)!(undefined);
      harness.manager.get.mockReturnValue({ code: "ABCD", players, game: null });
      harness.handlers.get(EVENTS.GAME_END)!({ results: { gameId: "g", ranking: [] } });

      expect(harness.manager.stopGame).not.toHaveBeenCalled();
    });
  });

  describe("PLAYER_INPUT", () => {
    it("ignores input from a socket that is not a player", () => {
      harness.handlers.get(EVENTS.PLAYER_INPUT)!({
        action: "move",
      });

      expect(harness.io.to).not.toHaveBeenCalled();
    });

    it("relays to the console an input that matches the player's layout", () => {
      Object.assign(harness.socket.data, { role: "player", code: "ABCD", playerId: "player-1" });
      harness.controllers.set("ABCD", ["player-1"], fireLayout);

      harness.handlers.get(EVENTS.PLAYER_INPUT)!({
        componentId: "fire",
        value: { pressed: true },
        sentAt: 1000,
        extra: "dropped",
      });

      expect(harness.io.to).toHaveBeenCalledWith("console:ABCD");
      expect(harness.emit).toHaveBeenCalledWith(EVENTS.PLAYER_INPUT, {
        playerId: "player-1",
        componentId: "fire",
        value: { pressed: true },
        sentAt: 1000,
      });
    });

    it.each([
      ["without a layout", undefined, { componentId: "fire", value: { pressed: true } }],
      ["for an unknown component", fireLayout, { componentId: "nuke", value: { pressed: true } }],
      ["with a bad value", fireLayout, { componentId: "fire", value: { pressed: "yes" } }],
      ["without a payload", fireLayout, undefined],
    ])("rejects and logs an input %s", (_, layout, payload) => {
      const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
      Object.assign(harness.socket.data, { role: "player", code: "ABCD", playerId: "player-1" });
      if (layout) harness.controllers.set("ABCD", ["player-1"], layout);

      harness.handlers.get(EVENTS.PLAYER_INPUT)!(payload);

      expect(harness.io.to).not.toHaveBeenCalled();
      expect(warn).toHaveBeenCalledWith(
        expect.stringMatching(/^\[server\] Rejected an input of player player-1 in room ABCD: /)
      );
      warn.mockRestore();
    });

    it("ignores input when player data is incomplete", () => {
      harness.socket.data = {
        role: "player",
        code: "ABCD",
      };

      harness.handlers.get(EVENTS.PLAYER_INPUT)!({
        action: "move",
      });

      expect(harness.io.to).not.toHaveBeenCalled();
    });
  });

  describe("CONTROLLER_SET", () => {
    function asConsole(players = [{ id: "p1" }, { id: "p2" }]) {
      Object.assign(harness.socket.data, { role: "console", code: "ABCD" });
      harness.manager.get.mockReturnValue({ code: "ABCD", players });
    }

    it("stores the layout and sends it to the targeted phones only", () => {
      asConsole();
      const ack = vi.fn();

      harness.handlers.get(EVENTS.CONTROLLER_SET)!(
        { playerIds: ["p1", "gone"], layout: fireLayout },
        ack
      );

      expect(harness.io.to).toHaveBeenCalledWith("player:ABCD:p1");
      expect(harness.io.to).not.toHaveBeenCalledWith("player:ABCD:p2");
      expect(harness.emit).toHaveBeenCalledWith(EVENTS.CONTROLLER_LAYOUT, fireLayout);
      expect(harness.controllers.get("ABCD", "p1")).toEqual(fireLayout);
      expect(harness.controllers.get("ABCD", "p2")).toBeUndefined();
      expect(ack).toHaveBeenCalledWith({ ok: true, playerIds: ["p1"] });
    });

    it("switches a phone from a vote to a joystick during the game (E6-05)", () => {
      const store = new ControllerStore();
      const tv = createHarness(store);
      const phone = createHarness(store);
      Object.assign(tv.socket.data, { role: "console", code: "ABCD" });
      tv.manager.get.mockReturnValue({ code: "ABCD", players: [{ id: "p1" }] });
      Object.assign(phone.socket.data, { role: "player", code: "ABCD", playerId: "p1" });
      const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
      const vote = {
        id: "vote",
        components: [{ id: "pick", type: "choice" as const, label: "Vote", options: ["A", "B"] }],
      };
      const race = {
        id: "race",
        orientation: "landscape" as const,
        components: [{ id: "move", type: "joystick" as const, label: "Steer" }],
      };

      tv.handlers.get(EVENTS.CONTROLLER_SET)!({ playerIds: ["p1"], layout: vote });
      phone.handlers.get(EVENTS.PLAYER_INPUT)!({ componentId: "pick", value: { index: 1 } });
      tv.handlers.get(EVENTS.CONTROLLER_SET)!({ playerIds: ["p1"], layout: race });
      phone.handlers.get(EVENTS.PLAYER_INPUT)!({ componentId: "pick", value: { index: 0 } });
      phone.handlers.get(EVENTS.PLAYER_INPUT)!({ componentId: "move", value: { x: 1, y: 0 } });

      // The same connection gets both layouts, in order: no reload, no reconnection.
      expect(tv.io.to).toHaveBeenCalledWith("player:ABCD:p1");
      expect(tv.emit.mock.calls).toEqual([
        [EVENTS.CONTROLLER_LAYOUT, vote],
        [EVENTS.CONTROLLER_LAYOUT, race],
      ]);
      // Inputs follow the current layout: the vote is closed once the joystick is shown.
      expect(phone.emit.mock.calls).toEqual([
        [EVENTS.PLAYER_INPUT, { playerId: "p1", componentId: "pick", value: { index: 1 } }],
        [EVENTS.PLAYER_INPUT, { playerId: "p1", componentId: "move", value: { x: 1, y: 0 } }],
      ]);
      expect(warn).toHaveBeenCalledWith(expect.stringMatching(/no component "pick"/));
      warn.mockRestore();
    });

    it("refuses a socket that is not the room's console", () => {
      Object.assign(harness.socket.data, { role: "player", code: "ABCD", playerId: "p1" });
      const ack = vi.fn();

      harness.handlers.get(EVENTS.CONTROLLER_SET)!({ playerIds: ["p1"], layout: fireLayout }, ack);

      expect(ack).toHaveBeenCalledWith({
        ok: false,
        error: "Only the console of a room can do this",
      });
      expect(harness.io.to).not.toHaveBeenCalled();
    });

    it("refuses bad player ids and invalid layouts, without an ack too", () => {
      asConsole();
      const ack = vi.fn();
      harness.handlers.get(EVENTS.CONTROLLER_SET)!({ playerIds: "p1", layout: fireLayout }, ack);
      harness.handlers.get(EVENTS.CONTROLLER_SET)!(
        { playerIds: ["p1"], layout: { id: "bad", components: [{ type: "joystick" }] } },
        ack
      );
      expect(ack).toHaveBeenNthCalledWith(1, {
        ok: false,
        error: "playerIds must be a list of player ids",
      });
      expect(ack.mock.calls[1]?.[0]).toMatchObject({ ok: false });
      expect(ack.mock.calls[1]?.[0].error).toMatch(/^Invalid layout: components\[0\] \(joystick\)/);

      expect(() => harness.handlers.get(EVENTS.CONTROLLER_SET)!(undefined)).not.toThrow();
      expect(harness.io.to).not.toHaveBeenCalled();
    });
  });

  describe("private messages and feedback (E7-06)", () => {
    function asConsole() {
      Object.assign(harness.socket.data, { role: "console", code: "ABCD" });
      harness.manager.get.mockReturnValue({
        code: "ABCD",
        players: [{ id: "p1" }, { id: "p2" }, { id: "p3" }],
      });
    }

    it("shows a secret role to one player: no other phone gets it", () => {
      asConsole();
      const secret = {
        id: "role",
        components: [{ id: "role", type: "label" as const, text: "You are the werewolf" }],
      };

      harness.handlers.get(EVENTS.CONTROLLER_SET)!({ playerIds: ["p2"], layout: secret });

      expect(harness.io.to.mock.calls).toEqual([["player:ABCD:p2"]]);
      expect(harness.emit.mock.calls).toEqual([[EVENTS.CONTROLLER_LAYOUT, secret]]);
      expect(harness.controllers.get("ABCD", "p1")).toBeUndefined();
      expect(harness.controllers.get("ABCD", "p3")).toBeUndefined();
    });

    it("sends a feedback to the targeted phones only, skipping players who left", () => {
      asConsole();
      const ack = vi.fn();

      harness.handlers.get(EVENTS.FEEDBACK_SET)!(
        { playerIds: ["p1", "p3", "gone"], feedback: { vibrate: [80, 40, 80] } },
        ack
      );

      expect(harness.io.to.mock.calls).toEqual([["player:ABCD:p1"], ["player:ABCD:p3"]]);
      expect(harness.emit.mock.calls).toEqual([
        [EVENTS.PLAYER_FEEDBACK, { vibrate: [80, 40, 80] }],
        [EVENTS.PLAYER_FEEDBACK, { vibrate: [80, 40, 80] }],
      ]);
      expect(ack).toHaveBeenCalledWith({ ok: true, playerIds: ["p1", "p3"] });
    });

    it("sends only the known fields of a feedback", () => {
      asConsole();

      harness.handlers.get(EVENTS.FEEDBACK_SET)!({
        playerIds: ["p2"],
        feedback: { vibrate: [60], script: "<img onerror=alert(1)>" },
      });

      expect(harness.emit).toHaveBeenCalledWith(EVENTS.PLAYER_FEEDBACK, { vibrate: [60] });
    });

    it("refuses a feedback from a phone, bad ids or an invalid feedback", () => {
      const ack = vi.fn();
      Object.assign(harness.socket.data, { role: "player", code: "ABCD", playerId: "p1" });
      harness.handlers.get(EVENTS.FEEDBACK_SET)!({ playerIds: ["p2"], feedback: {} }, ack);
      asConsole();
      harness.handlers.get(EVENTS.FEEDBACK_SET)!({ playerIds: "p2", feedback: {} }, ack);
      harness.handlers.get(EVENTS.FEEDBACK_SET)!(
        { playerIds: ["p2"], feedback: { vibrate: [60000] } },
        ack
      );
      harness.handlers.get(EVENTS.FEEDBACK_SET)!(
        { playerIds: ["p2"], feedback: { qte: { state: "boom" } } },
        ack
      );

      expect(ack.mock.calls.map(([response]) => response)).toEqual([
        { ok: false, error: "Only the console of a room can do this" },
        { ok: false, error: "playerIds must be a list of player ids" },
        {
          ok: false,
          error: "Invalid feedback: feedback.vibrate must be an array of non-negative numbers (ms)",
        },
        {
          ok: false,
          error: 'Invalid feedback: feedback.qte.state must be "start", "update" or "stop"',
        },
      ]);
      expect(() => harness.handlers.get(EVENTS.FEEDBACK_SET)!(undefined)).not.toThrow();
      expect(harness.io.to).not.toHaveBeenCalled();
    });
  });

  describe("PING", () => {
    it("answers with the value it received", () => {
      const ack = vi.fn();
      harness.handlers.get(EVENTS.PING)!(1234, ack);
      expect(ack).toHaveBeenCalledWith(1234);
    });

    it("does nothing without an acknowledgement callback", () => {
      expect(() => harness.handlers.get(EVENTS.PING)!(1234)).not.toThrow();
    });
  });

  describe("disconnect", () => {
    it("does nothing when the disconnected socket is not a player", () => {
      harness.handlers.get("disconnect")!();

      expect(harness.manager.removePlayer).not.toHaveBeenCalled();
    });

    it("removes a disconnected player", () => {
      harness.socket.data = {
        role: "player",
        code: "ABCD",
        playerId: "player-1",
      };

      const room = { code: "ABCD" };
      harness.manager.removePlayer.mockReturnValue(true);
      harness.manager.get.mockReturnValue(room);

      harness.handlers.get("disconnect")!();

      expect(harness.manager.removePlayer).toHaveBeenCalledWith("ABCD", "player-1");
      expect(harness.controllers.get("ABCD", "player-1")).toBeUndefined();
      expect(harness.manager.get).toHaveBeenCalledWith("ABCD");
      expect(harness.emit).toHaveBeenCalledWith(EVENTS.ROOM_STATE, room);
    });

    it("does not broadcast when the player was not removed", () => {
      harness.socket.data = {
        role: "player",
        code: "ABCD",
        playerId: "player-1",
      };

      harness.manager.removePlayer.mockReturnValue(false);

      harness.handlers.get("disconnect")!();

      expect(harness.manager.get).not.toHaveBeenCalled();
      expect(harness.emit).not.toHaveBeenCalled();
    });

    it("does not broadcast when the room no longer exists", () => {
      harness.socket.data = {
        role: "player",
        code: "ABCD",
        playerId: "player-1",
      };

      harness.manager.removePlayer.mockReturnValue(true);
      harness.manager.get.mockReturnValue(undefined);

      harness.handlers.get("disconnect")!();

      expect(harness.manager.get).toHaveBeenCalledWith("ABCD");
      expect(harness.emit).not.toHaveBeenCalled();
    });
  });
});

describe("acceptInput", () => {
  const layout = {
    id: "demo",
    components: [
      { id: "a", type: "button" as const, label: "Jump" },
      { id: "off", type: "button" as const, label: "Wait", disabled: true },
    ],
  };

  it("accepts a valid input and drops an invalid sentAt", () => {
    expect(
      acceptInput(layout, "p1", { componentId: "a", value: { pressed: true }, sentAt: "x" })
    ).toEqual({
      ok: true,
      event: { playerId: "p1", componentId: "a", value: { pressed: true } },
    });
  });

  it("hides offensive words of a text before the game gets it", () => {
    const withText = {
      id: "chat",
      components: [{ id: "say", type: "text" as const, label: "Message", maxLength: 60 }],
    };
    expect(
      acceptInput(withText, "p1", { componentId: "say", value: { text: "gg connard" } })
    ).toEqual({
      ok: true,
      event: { playerId: "p1", componentId: "say", value: { text: "gg *******" } },
    });
    expect(
      acceptInput(withText, "p1", { componentId: "say", value: { text: "I have one!" } })
    ).toEqual({
      ok: true,
      event: { playerId: "p1", componentId: "say", value: { text: "I have one!" } },
    });
  });

  it("explains why it rejects a disabled component, a missing layout and a non-object", () => {
    expect(acceptInput(layout, "p1", { componentId: "off", value: { pressed: true } })).toEqual({
      ok: false,
      error: '"off" is disabled',
    });
    expect(acceptInput(undefined, "p1", { componentId: "a", value: { pressed: true } })).toEqual({
      ok: false,
      error: "the player has no controller",
    });
    expect(acceptInput(layout, "p1", null)).toEqual({
      ok: false,
      error: "the input must be an object",
    });
  });
});

describe("gameOverFor", () => {
  const results = { ranking: ["b", "a"], scores: { a: 4 } };

  it("gives a ranked player their place out of the ranked players, and their score", () => {
    expect(gameOverFor("a", "ended", results)).toEqual({
      reason: "ended",
      rank: 2,
      ranked: 2,
      score: 4,
    });
    expect(gameOverFor("b", "ended", results)).toEqual({
      reason: "ended",
      rank: 1,
      ranked: 2,
      score: null,
    });
  });

  it("gives no place without results", () => {
    expect(gameOverFor("a", "crashed")).toEqual({
      reason: "crashed",
      rank: null,
      ranked: 0,
      score: null,
    });
  });
});

describe("cleanResults", () => {
  const room = {
    players: [
      { id: "a", pseudo: "Al", avatar: "🦊" },
      { id: "b", pseudo: "Bo", avatar: "🐸" },
    ],
  };

  it("keeps the players of the room, each ranked once, and finite scores", () => {
    expect(
      cleanResults(room, {
        gameId: "g",
        ranking: ["b", "ghost", "b", 3, "a"],
        scores: { a: 2, b: Number.NaN, ghost: 9 },
      })
    ).toEqual({ gameId: "g", ranking: ["b", "a"], scores: { a: 2 } });
  });

  it("refuses results without a game id or a ranking", () => {
    expect(cleanResults(room, null)).toBeNull();
    expect(cleanResults(room, { gameId: "", ranking: [] })).toBeNull();
    expect(cleanResults(room, { gameId: "g" })).toBeNull();
    expect(cleanResults(room, { gameId: "g", ranking: [] })).toEqual({
      gameId: "g",
      ranking: [],
      scores: {},
    });
  });
});
