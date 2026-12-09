import { describe, it, expect, vi, beforeEach } from "vitest";
import type { Server, Socket } from "socket.io";
import type { RoomManager } from "../rooms/manager";
import { EVENTS } from "@byoc/protocol";
import { acceptInput, registerHandlers } from "./handlers";

type Handler = (...args: unknown[]) => void;

function createHarness() {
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
    removePlayer: vi.fn(),
  };

  registerHandlers(io as unknown as Server, manager as unknown as RoomManager);
  connectionHandler!(socket as unknown as Socket);

  return { handlers, socket, io, manager, emit };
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
      expect(harness.socket.join).toHaveBeenCalledWith("players:ABCD");
      expect(harness.io.to).toHaveBeenCalledWith("console:ABCD");
      expect(harness.emit).toHaveBeenCalledWith(EVENTS.ROOM_STATE, room);
      expect(ack).toHaveBeenCalledWith({
        ok: true,
        playerId: "player-1",
        isHost: true,
      });
    });

    it("sends GAME_STARTED when the room already has a game", () => {
      const game = { id: "game-1" };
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

      expect(harness.socket.emit).toHaveBeenCalledWith(EVENTS.GAME_STARTED, game);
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
    const layout = { id: "demo", components: [{ id: "a", type: "button", label: "Jump" }] };

    it("starts the game and sends it to the console and the players", () => {
      const room = { code: "ABCD", game: { name: "Test game", layout } };
      harness.manager.startGame.mockReturnValue(room);

      harness.handlers.get(EVENTS.GAME_START)!({ code: "ABCD", name: "Test game", layout });

      expect(harness.manager.startGame).toHaveBeenCalledWith("ABCD", "Test game", layout);
      expect(harness.io.to).toHaveBeenCalledWith("console:ABCD");
      expect(harness.io.to).toHaveBeenCalledWith("players:ABCD");
      expect(harness.emit).toHaveBeenCalledWith(EVENTS.ROOM_STATE, room);
      expect(harness.emit).toHaveBeenCalledWith(EVENTS.GAME_STARTED, room.game);
    });

    it("rejects a game whose layout is invalid", () => {
      const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

      harness.handlers.get(EVENTS.GAME_START)!({
        code: "ABCD",
        name: "Broken game",
        layout: { components: [{ type: "button" }] },
      });

      expect(harness.manager.startGame).not.toHaveBeenCalled();
      expect(warn).toHaveBeenCalled();
      warn.mockRestore();
    });

    it("ignores errors when starting a game", () => {
      harness.manager.startGame.mockImplementation(() => {
        throw new Error("Cannot start game");
      });

      expect(() => {
        harness.handlers.get(EVENTS.GAME_START)!({ code: "ABCD", name: "Test game", layout });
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
      expect(harness.io.to).toHaveBeenCalledWith("players:ABCD");
      expect(harness.emit).toHaveBeenCalledWith(EVENTS.ROOM_STATE, room);
      expect(harness.emit).toHaveBeenCalledWith(EVENTS.GAME_STOPPED);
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

  describe("PLAYER_INPUT", () => {
    const layout = {
      id: "demo",
      components: [
        { id: "a", type: "button", label: "Jump" },
        { id: "stick", type: "joystick", label: "Move" },
      ],
    };

    const asPlayer = () =>
      Object.assign(harness.socket.data, { role: "player", code: "ABCD", playerId: "player-1" });

    it("ignores input from a socket that is not a player", () => {
      harness.handlers.get(EVENTS.PLAYER_INPUT)!({ componentId: "a", value: { pressed: true } });

      expect(harness.io.to).not.toHaveBeenCalled();
    });

    it("forwards a valid input to the console, with known fields only", () => {
      asPlayer();
      harness.manager.get.mockReturnValue({ code: "ABCD", game: { name: "demo", layout } });

      harness.handlers.get(EVENTS.PLAYER_INPUT)!({
        componentId: "stick",
        value: { x: 0.5, y: -1 },
        sentAt: 1000,
        extra: "dropped",
      });

      expect(harness.io.to).toHaveBeenCalledWith("console:ABCD");
      expect(harness.emit).toHaveBeenCalledWith(EVENTS.PLAYER_INPUT, {
        playerId: "player-1",
        componentId: "stick",
        value: { x: 0.5, y: -1 },
        sentAt: 1000,
      });
    });

    it("rejects an input that does not match the current layout", () => {
      asPlayer();
      harness.manager.get.mockReturnValue({ code: "ABCD", game: { name: "demo", layout } });

      harness.handlers.get(EVENTS.PLAYER_INPUT)!({ componentId: "stick", value: { x: 5, y: 0 } });
      harness.handlers.get(EVENTS.PLAYER_INPUT)!({
        componentId: "ghost",
        value: { pressed: true },
      });

      expect(harness.emit).not.toHaveBeenCalled();
    });

    it("rejects input when no game is running", () => {
      asPlayer();
      harness.manager.get.mockReturnValue({ code: "ABCD", game: null });

      harness.handlers.get(EVENTS.PLAYER_INPUT)!({ componentId: "a", value: { pressed: true } });

      expect(harness.emit).not.toHaveBeenCalled();
    });

    it("ignores input when player data is incomplete", () => {
      harness.socket.data = { role: "player", code: "ABCD" };

      harness.handlers.get(EVENTS.PLAYER_INPUT)!({ componentId: "a", value: { pressed: true } });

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
      playerId: "p1",
      componentId: "a",
      value: { pressed: true },
    });
  });

  it("rejects a disabled component, a missing layout and a non-object payload", () => {
    expect(acceptInput(layout, "p1", { componentId: "off", value: { pressed: true } })).toBeNull();
    expect(acceptInput(undefined, "p1", { componentId: "a", value: { pressed: true } })).toBeNull();
    expect(acceptInput(layout, "p1", null)).toBeNull();
  });
});
