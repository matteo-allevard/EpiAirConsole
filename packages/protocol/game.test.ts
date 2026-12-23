import { describe, expect, it } from "vitest";
import {
  GAME_PROTOCOL_VERSION,
  isGamePlayer,
  parseConsoleMessage,
  parseFeedbackSpec,
  parseGameMessage,
  toEnvelope,
  VIBRATE_MAX_STEPS,
  VIBRATE_MAX_TOTAL_MS,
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

describe("setController and input messages", () => {
  const layout = { id: "main", components: [{ type: "button", id: "fire", label: "Fire" }] };

  it("accepts a layout for every player or for some of them", () => {
    for (const target of ["all", ["p1", "p2"], []]) {
      const message = { type: "setController", payload: { target, layout } };
      expect(parseGameMessage(toEnvelope(message))).toEqual({ ok: true, message });
    }
  });

  it("rejects a bad target or an invalid layout, with the reason", () => {
    for (const target of ["p1", [""], [3], null]) {
      const result = parseGameMessage({
        byoc: 1,
        type: "setController",
        payload: { target, layout },
      });
      expect(result).toEqual({
        ok: false,
        error: '"setController" message: payload.target must be "all" or a list of player ids',
      });
    }
    const result = parseGameMessage({
      byoc: 1,
      type: "setController",
      payload: {
        target: "all",
        layout: { id: "main", components: [{ type: "button", id: "fire" }] },
      },
    });
    expect(result).toEqual({
      ok: false,
      error:
        '"setController" message: invalid layout: components[0] (button "fire"): label must be a non-empty string, read by screen readers',
    });
  });

  it("accepts an input from the console", () => {
    const message = {
      type: "input",
      payload: { playerId: "p1", component: "fire", value: { pressed: true } },
    };
    expect(parseConsoleMessage(toEnvelope(message))).toEqual({ ok: true, message });
  });

  it.each([
    [{ component: "fire", value: {} }, "payload.playerId"],
    [{ playerId: "p1", component: "", value: {} }, "payload.component"],
    [{ playerId: "p1", component: "fire", value: true }, "payload.value"],
  ])("rejects an incomplete input %j", (payload, error) => {
    const result = parseConsoleMessage({ byoc: 1, type: "input", payload });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain(error);
  });
});

describe("lifecycle and health messages (E7-05, E7-07)", () => {
  const fromGame = (type: string, payload: unknown) => parseGameMessage({ byoc: 1, type, payload });
  const fromConsole = (type: string, payload: unknown) =>
    parseConsoleMessage({ byoc: 1, type, payload });

  it("reads start, pause, resume and heartbeat from the console", () => {
    for (const type of ["start", "pause", "resume"]) {
      expect(fromConsole(type, { extra: true })).toEqual({
        ok: true,
        message: { type, payload: {} },
      });
    }
    expect(fromConsole("heartbeat", { seq: 4 })).toEqual({
      ok: true,
      message: { type: "heartbeat", payload: { seq: 4 } },
    });
    expect(fromConsole("heartbeat", { seq: -1 }).ok).toBe(false);
    expect(fromGame("heartbeat", { seq: 1.5 }).ok).toBe(false);
  });

  it("reads the turn and refuses a list with a repeated or empty id", () => {
    expect(fromGame("setTurn", { playerIds: ["p1"] })).toEqual({
      ok: true,
      message: { type: "setTurn", payload: { playerIds: ["p1"] } },
    });
    expect(fromGame("setTurn", { playerIds: ["p1", "p1"] })).toEqual({
      ok: false,
      error: '"setTurn" message: payload.playerIds contains the same id twice',
    });
    expect(fromGame("setTurn", { playerIds: [""] }).ok).toBe(false);
  });

  it("reads scores and refuses one that is not a finite number", () => {
    expect(fromGame("setScores", { scores: { p1: 3, p2: -1 } })).toEqual({
      ok: true,
      message: { type: "setScores", payload: { scores: { p1: 3, p2: -1 } } },
    });
    expect(fromGame("setScores", { scores: { p1: Infinity } })).toEqual({
      ok: false,
      error: '"setScores" message: payload.scores["p1"] must be a finite number',
    });
    expect(fromGame("setScores", { scores: [1] }).ok).toBe(false);
  });

  it("reads an achievement, titled with its id when it has no title", () => {
    expect(fromGame("achievement", { playerId: "p1", id: " first " })).toEqual({
      ok: true,
      message: { type: "achievement", payload: { playerId: "p1", id: "first", title: "first" } },
    });
    expect(fromGame("achievement", { playerId: "p1", id: "x", title: "y".repeat(61) }).ok).toBe(
      false
    );
    expect(fromGame("achievement", { id: "x" }).ok).toBe(false);
  });

  it("reads the end, with scores optional", () => {
    expect(fromGame("end", { ranking: ["p2", "p1"] })).toEqual({
      ok: true,
      message: { type: "end", payload: { ranking: ["p2", "p1"], scores: {} } },
    });
    expect(fromGame("end", { ranking: ["p1"], scores: { p1: "10" } }).ok).toBe(false);
    expect(fromGame("end", {}).ok).toBe(false);
  });

  it("always accepts an error, so that a broken game is still unloaded", () => {
    expect(fromGame("error", { message: "  boom  " })).toEqual({
      ok: true,
      message: { type: "error", payload: { message: "boom" } },
    });
    expect(fromGame("error", {})).toEqual({
      ok: true,
      message: { type: "error", payload: { message: "Unknown error" } },
    });
    const long = fromGame("error", { message: "x".repeat(900) });
    expect(long.ok && long.message.type === "error" && long.message.payload.message.length).toBe(
      500
    );
  });
});

describe("feedback (E7-06)", () => {
  const sound = { waveform: "sine", frequency: 440, frequencyEnd: 220, durationMs: 200 };

  it("accepts a sound, a vibration and the QTE tone for some players or for all", () => {
    for (const target of ["all", ["p2"]]) {
      const feedback = { sound, vibrate: [80, 40, 80], qte: { state: "update", hotness: 0.5 } };
      const message = { type: "feedback", payload: { target, feedback } };
      expect(parseGameMessage(toEnvelope(message))).toEqual({ ok: true, message });
    }
  });

  it("keeps only the known fields", () => {
    expect(parseFeedbackSpec({ vibrate: [60], html: "<b>hi</b>" })).toEqual({ vibrate: [60] });
    expect(parseFeedbackSpec({})).toEqual({});
  });

  it("refuses a vibration that is too long or has too many steps", () => {
    expect(parseFeedbackSpec({ vibrate: Array(VIBRATE_MAX_STEPS).fill(100) })).toEqual({
      vibrate: Array(VIBRATE_MAX_STEPS).fill(100),
    });
    expect(parseFeedbackSpec({ vibrate: Array(VIBRATE_MAX_STEPS + 1).fill(100) })).toBe(
      `feedback.vibrate must have at most ${VIBRATE_MAX_STEPS} steps`
    );
    expect(parseFeedbackSpec({ vibrate: [VIBRATE_MAX_TOTAL_MS] })).toEqual({
      vibrate: [VIBRATE_MAX_TOTAL_MS],
    });
    expect(parseFeedbackSpec({ vibrate: [3000, 1000, 1001] })).toBe(
      `feedback.vibrate must last at most ${VIBRATE_MAX_TOTAL_MS} ms in all`
    );
  });

  it("refuses a bad target or an invalid feedback, with the reason", () => {
    const bad = [
      { target: "p1", feedback: {} },
      { target: ["p1"], feedback: null },
      { target: ["p1"], feedback: { vibrate: [-1] } },
      { target: ["p1"], feedback: { vibrate: "200" } },
      { target: ["p1"], feedback: { qte: { state: "update" } } },
      { target: ["p1"], feedback: { sound: { ...sound, waveform: "noise" } } },
    ];
    for (const payload of bad) {
      const result = parseGameMessage(toEnvelope({ type: "feedback", payload }));
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error).toMatch(/^"feedback" message: /);
    }
  });
});
