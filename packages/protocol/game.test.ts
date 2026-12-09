import { describe, expect, it } from "vitest";
import {
  GAME_PROTOCOL_VERSION,
  isGamePlayer,
  parseConsoleMessage,
  parseGameMessage,
  toEnvelope,
  type GamePlayer,
} from "./game";

const alice: GamePlayer = {
  id: "p1",
  pseudo: "Alice",
  avatar: "🦊",
  isHost: true,
  connected: true,
};

describe("toEnvelope", () => {
  it("adds the protocol version to the message", () => {
    expect(toEnvelope({ type: "hello", payload: { sdkVersion: "0.1.0" } })).toEqual({
      byoc: GAME_PROTOCOL_VERSION,
      type: "hello",
      payload: { sdkVersion: "0.1.0" },
    });
  });
});

describe("isGamePlayer", () => {
  it("accepts a complete player", () => {
    expect(isGamePlayer(alice)).toBe(true);
  });

  it.each([
    ["no id", { ...alice, id: "" }],
    ["a numeric pseudo", { ...alice, pseudo: 3 }],
    ["no connected flag", { id: "p1", pseudo: "A", avatar: "🦊", isHost: false }],
    ["null", null],
  ])("refuses a player with %s", (_, value) => {
    expect(isGamePlayer(value)).toBe(false);
  });
});

describe("parseGameMessage", () => {
  it("accepts a hello message", () => {
    const result = parseGameMessage(
      toEnvelope({ type: "hello", payload: { sdkVersion: "0.1.0" } })
    );
    expect(result).toEqual({
      ok: true,
      message: { type: "hello", payload: { sdkVersion: "0.1.0" } },
    });
  });

  it.each([
    ["a string", "hello", "message is not an object"],
    ["an array", [], "message is not an object"],
    ["another envelope version", { byoc: 2, type: "hello", payload: {} }, "envelope version: 2"],
    ["no envelope", { type: "hello", payload: {} }, "envelope version: undefined"],
    ["no type", { byoc: 1, payload: {} }, "no type"],
    ["no payload", { byoc: 1, type: "hello" }, "no payload object"],
    ["no SDK version", { byoc: 1, type: "hello", payload: {} }, "sdkVersion"],
    [
      "an unknown type",
      { byoc: 1, type: "cheat", payload: {} },
      'unknown message type from the game: "cheat"',
    ],
  ])("rejects %s", (_, data, error) => {
    const result = parseGameMessage(data);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain(error);
  });
});

describe("parseConsoleMessage", () => {
  it.each(["welcome", "players"] as const)("accepts a %s message with a player list", (type) => {
    const result = parseConsoleMessage(toEnvelope({ type, payload: { players: [alice] } }));
    expect(result).toEqual({ ok: true, message: { type, payload: { players: [alice] } } });
  });

  it("accepts an empty player list", () => {
    const result = parseConsoleMessage(toEnvelope({ type: "players", payload: { players: [] } }));
    expect(result.ok).toBe(true);
  });

  it.each([
    ["no player list", { players: "Alice" }, "must be an array"],
    ["an invalid player", { players: [alice, { id: "p2" }] }, "players[1] is not a valid player"],
    ["the same player twice", { players: [alice, alice] }, "same id twice"],
  ])("rejects a list with %s", (_, payload, error) => {
    const result = parseConsoleMessage({ byoc: 1, type: "players", payload });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain(error);
  });

  it("rejects an unknown type", () => {
    const result = parseConsoleMessage({ byoc: 1, type: "hello", payload: { sdkVersion: "1" } });
    expect(result).toEqual({
      ok: false,
      error: 'unknown message type from the console: "hello"',
    });
  });

  it("rejects a message without a valid envelope", () => {
    expect(parseConsoleMessage(null).ok).toBe(false);
  });
});
