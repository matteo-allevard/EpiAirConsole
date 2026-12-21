import { describe, it, expect } from "vitest";
import { RoomManager } from "./manager";

describe("RoomManager", () => {
  it("creates a room with a code", () => {
    const m = new RoomManager();
    const room = m.create();
    expect(room.code).toMatch(/^[A-HJ-KM-NP-Z2-9]{4}$/);
    expect(room.players).toEqual([]);
    expect(room.hostId).toBeNull();
    expect(room.game).toBeNull();
  });

  it("supports multiple rooms in parallel", () => {
    const m = new RoomManager();
    const codes = new Set<string>();
    for (let i = 0; i < 50; i++) codes.add(m.create().code);
    expect(m.size()).toBe(50);
    expect(codes.size).toBe(50);
  });

  it("retrieves a room by code, case-insensitive", () => {
    const m = new RoomManager();
    const room = m.create();
    expect(m.get(room.code.toLowerCase())?.code).toBe(room.code);
  });

  it("returns undefined for unknown code", () => {
    const m = new RoomManager();
    expect(m.get("ZZZZ")).toBeUndefined();
  });

  it("deletes a room", () => {
    const m = new RoomManager();
    const room = m.create();
    expect(m.delete(room.code)).toBe(true);
    expect(m.get(room.code)).toBeUndefined();
  });
});

describe("RoomManager — players", () => {
  it("adds a player with a valid pseudo and avatar", () => {
    const m = new RoomManager();
    const room = m.create();
    const { player } = m.addPlayer(room.code, "Alice", "🦊");
    expect(player.pseudo).toBe("Alice");
    expect(player.avatar).toBe("🦊");
    expect(player.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(m.get(room.code)?.players).toHaveLength(1);
  });

  it("trims the pseudo", () => {
    const m = new RoomManager();
    const room = m.create();
    const { player } = m.addPlayer(room.code, "  Bob  ", "🐸");
    expect(player.pseudo).toBe("Bob");
  });

  it("rejects a pseudo that is too short", () => {
    const m = new RoomManager();
    const room = m.create();
    expect(() => m.addPlayer(room.code, "A", "🦊")).toThrow(/between 2 and 20/);
  });

  it("rejects a pseudo that is too long", () => {
    const m = new RoomManager();
    const room = m.create();
    expect(() => m.addPlayer(room.code, "A".repeat(21), "🦊")).toThrow(/between 2 and 20/);
  });

  it("rejects an offensive pseudo, even disguised, and keeps the room unchanged", () => {
    const m = new RoomManager();
    const room = m.create();
    expect(() => m.addPlayer(room.code, "Connard", "🦊")).toThrow(/nickname is not allowed/);
    expect(() => m.addPlayer(room.code, "xX_b1tch_Xx", "🦊")).toThrow(/nickname is not allowed/);
    expect(() => m.addPlayer(room.code, "GrosConnard69", "🦊")).toThrow(/nickname is not allowed/);
    expect(m.get(room.code)?.players).toHaveLength(0);
    expect(m.get(room.code)?.hostId).toBeNull();
  });

  it("falls back to the first avatar if the avatar is unknown", () => {
    const m = new RoomManager();
    const room = m.create();
    const { player } = m.addPlayer(room.code, "Alice", "🚀");
    expect(player.avatar).toBe("🦊");
  });

  it("rejects the 9th player", () => {
    const m = new RoomManager();
    const room = m.create();
    for (let i = 0; i < 8; i++) m.addPlayer(room.code, `Player${i}`, "🦊");
    expect(() => m.addPlayer(room.code, "Player9", "🦊")).toThrow(/full/);
  });

  it("throws when the room does not exist", () => {
    const m = new RoomManager();
    expect(() => m.addPlayer("ZZZZ", "Alice", "🦊")).toThrow(/not found/);
  });

  it("removes a player by id", () => {
    const m = new RoomManager();
    const room = m.create();
    const { player: alice } = m.addPlayer(room.code, "Alice", "🦊");
    m.addPlayer(room.code, "Bob", "🐸");
    const removed = m.removePlayer(room.code, alice.id);
    expect(removed?.pseudo).toBe("Alice");
    expect(m.get(room.code)?.players).toHaveLength(1);
  });

  it("returns undefined when removing an unknown player", () => {
    const m = new RoomManager();
    const room = m.create();
    expect(m.removePlayer(room.code, "no-such-id")).toBeUndefined();
  });
});

describe("RoomManager — host", () => {
  it("makes the first joiner the host", () => {
    const m = new RoomManager();
    const room = m.create();
    const { player, isHost } = m.addPlayer(room.code, "Alice", "🦊");
    expect(isHost).toBe(true);
    expect(m.get(room.code)?.hostId).toBe(player.id);
  });

  it("does not make the second joiner the host", () => {
    const m = new RoomManager();
    const room = m.create();
    const a = m.addPlayer(room.code, "Alice", "🦊");
    const b = m.addPlayer(room.code, "Bob", "🐸");
    expect(a.isHost).toBe(true);
    expect(b.isHost).toBe(false);
  });

  it("promotes the next player when the host leaves", () => {
    const m = new RoomManager();
    const room = m.create();
    const a = m.addPlayer(room.code, "Alice", "🦊");
    const b = m.addPlayer(room.code, "Bob", "🐸");
    m.removePlayer(room.code, a.player.id);
    expect(m.get(room.code)?.hostId).toBe(b.player.id);
  });

  it("clears hostId when the last player leaves", () => {
    const m = new RoomManager();
    const room = m.create();
    const a = m.addPlayer(room.code, "Alice", "🦊");
    m.removePlayer(room.code, a.player.id);
    expect(m.get(room.code)?.hostId).toBeNull();
  });

  it("does not change host when a non-host leaves", () => {
    const m = new RoomManager();
    const room = m.create();
    const a = m.addPlayer(room.code, "Alice", "🦊");
    const b = m.addPlayer(room.code, "Bob", "🐸");
    m.removePlayer(room.code, b.player.id);
    expect(m.get(room.code)?.hostId).toBe(a.player.id);
  });
});

describe("RoomManager — game", () => {
  it("starts a game with a layout", () => {
    const m = new RoomManager();
    const room = m.create();
    m.addPlayer(room.code, "Alice", "🦊");
    const updated = m.startGame(room.code, "demo", {
      id: "demo",
      components: [{ id: "title", type: "label", text: "Demo" }],
    });
    expect(updated.game).not.toBeNull();
    expect(updated.game?.name).toBe("demo");
    expect(updated.game).toMatchObject({ paused: false, turn: [] });
  });

  it("rejects starting a second game", () => {
    const m = new RoomManager();
    const room = m.create();
    m.addPlayer(room.code, "Alice", "🦊");
    m.startGame(room.code, "demo", { id: "demo", components: [] });
    expect(() => m.startGame(room.code, "demo2", { id: "demo", components: [] })).toThrow(
      /already running/
    );
  });

  it("stops a game", () => {
    const m = new RoomManager();
    const room = m.create();
    m.addPlayer(room.code, "Alice", "🦊");
    m.startGame(room.code, "demo", { id: "demo", components: [] });
    const stopped = m.stopGame(room.code);
    expect(stopped.game).toBeNull();
  });

  it("stores the pause and the turn, without players who are not in the room", () => {
    const m = new RoomManager();
    const room = m.create();
    const { player } = m.addPlayer(room.code, "Alice", "🦊");
    m.startGame(room.code, "demo", { id: "demo", components: [] });
    const updated = m.setGameStatus(room.code.toLowerCase(), {
      paused: true,
      turn: [player.id, "ghost"],
    });
    expect(updated.game).toMatchObject({ paused: true, turn: [player.id] });
  });

  it("refuses a status without a room or without a game", () => {
    const m = new RoomManager();
    expect(() => m.setGameStatus("ZZZZ", { paused: false, turn: [] })).toThrow(/Room not found/);
    const room = m.create();
    expect(() => m.setGameStatus(room.code, { paused: false, turn: [] })).toThrow(
      /No game is running/
    );
  });
});
