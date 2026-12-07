import { describe, it, expect, vi, beforeEach } from "vitest";
import type { Server, Socket } from "socket.io";
import type { RoomManager } from "../rooms/manager";
import { EVENTS } from "@byoc/protocol";
import { registerHandlers } from "./handlers";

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
      };

      harness.manager.startGame.mockReturnValue(room);

      harness.handlers.get(EVENTS.GAME_START)!({
        code: "ABCD",
        name: "Test game",
        layout: { components: [] },
      });

      expect(harness.manager.startGame).toHaveBeenCalledWith("ABCD", "Test game", {
        components: [],
      });
      expect(harness.io.to).toHaveBeenCalledWith("console:ABCD");
      expect(harness.emit).toHaveBeenCalledWith(EVENTS.ROOM_STATE, room);
      expect(harness.emit).toHaveBeenCalledWith(EVENTS.GAME_STARTED, room.game);
    });

    it("ignores errors when starting a game", () => {
      harness.manager.startGame.mockImplementation(() => {
        throw new Error("Cannot start game");
      });

      expect(() => {
        harness.handlers.get(EVENTS.GAME_START)!({
          code: "ABCD",
          name: "Test game",
          layout: { components: [] },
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
    it("ignores input from a socket that is not a player", () => {
      harness.handlers.get(EVENTS.PLAYER_INPUT)!({
        action: "move",
      });

      expect(harness.io.to).not.toHaveBeenCalled();
    });

    it("broadcasts input from a registered player", () => {
      Object.assign(harness.socket.data, {
        role: "player",
        code: "ABCD",
        playerId: "player-1",
      });

      const payload = { action: "move", x: 10, y: 20 };

      harness.handlers.get(EVENTS.PLAYER_INPUT)!(payload);

      expect(harness.io.to).toHaveBeenCalledWith("console:ABCD");
      expect(harness.emit).toHaveBeenCalledWith(EVENTS.PLAYER_INPUT, {
        playerId: "player-1",
        ...payload,
      });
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
