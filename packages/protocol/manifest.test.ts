import { describe, expect, it } from "vitest";
import { isGameFilePath, parseManifest, satisfiesSdkRange, type GameManifest } from "./manifest";

const valid: GameManifest = {
  manifestVersion: 1,
  id: "aetherhold",
  name: "Aetherhold",
  version: "0.1.0",
  sdk: "^1.0.0",
  description: "Turn-based asymmetric tower defense, 1 vs 1.",
  players: { min: 2, max: 2 },
  durationMinutes: 15,
  entry: "index.html",
  components: ["button", "label", "choice", "list", "timer"],
  sensors: [],
  requires: [],
  permissions: [],
  sounds: { hit: "sounds/hit.ogg" },
  accessibility: ["colour-blind", "slow-mode", "reduced-motion", "no-flashing", "screen-reader"],
};

function errorsOf(changes: Record<string, unknown>): string[] {
  const result = parseManifest({ ...valid, ...changes });
  return result.ok ? [] : result.errors;
}

describe("parseManifest", () => {
  it("accepts the manifest of ADR 0005", () => {
    expect(parseManifest(valid)).toEqual({ ok: true, manifest: valid });
  });

  it("refuses anything that is not an object", () => {
    for (const value of [null, [], "manifest", 1]) {
      expect(parseManifest(value)).toEqual({
        ok: false,
        errors: ["the manifest must be a JSON object"],
      });
    }
  });

  it("lists every missing and unknown field, and nothing else", () => {
    const incomplete: Record<string, unknown> = {
      ...valid,
      player: { min: 1, max: 2 },
      version: 3,
    };
    delete incomplete.name;
    delete incomplete.sounds;
    expect(parseManifest(incomplete)).toEqual({
      ok: false,
      errors: ['missing field "name"', 'missing field "sounds"', 'unknown field "player"'],
    });
  });

  it("refuses another manifest version", () => {
    expect(errorsOf({ manifestVersion: 2 })).toEqual(["manifestVersion must be 1"]);
  });

  it.each(["My-Game", "my_game", "-game", "game-", "", "a\b".repeat(41), 42])(
    "refuses the id %j",
    (id) => {
      expect(errorsOf({ id })).toHaveLength(1);
      expect(errorsOf({ id })[0]).toMatch(/^id must be/);
    }
  );

  it("refuses an empty or too long name and description", () => {
    expect(errorsOf({ name: "  " })).toEqual(["name must be a non-empty string"]);
    expect(errorsOf({ name: "x".repeat(41) })).toEqual(["name must be at most 40 characters"]);
    expect(errorsOf({ description: 7 })).toEqual(["description must be a non-empty string"]);
    expect(errorsOf({ description: "x".repeat(281) })).toEqual([
      "description must be at most 280 characters",
    ]);
  });

  it("checks the game version and the SDK range", () => {
    expect(errorsOf({ version: "1.0" })).toEqual([
      'version must be "major.minor.patch", like "1.0.0"',
    ]);
    expect(errorsOf({ version: "01.0.0" })).toHaveLength(1);
    expect(errorsOf({ sdk: "1.0.0" })).toEqual([]);
    expect(errorsOf({ sdk: "~1.0.0" })).toEqual([]);
    for (const sdk of [">=1.0.0", "^1", "latest", "*"]) {
      expect(errorsOf({ sdk })).toEqual([
        'sdk must be a version or a range like "^1.0.0" or "~1.0.0"',
      ]);
    }
  });

  it("checks the player count", () => {
    expect(errorsOf({ players: { min: 1, max: 8 } })).toEqual([]);
    expect(errorsOf({ players: { min: 1.5, max: 2 } })).toEqual([
      "players must be { min, max } with whole numbers",
    ]);
    expect(errorsOf({ players: 2 })).toHaveLength(1);
    for (const players of [
      { min: 0, max: 2 },
      { min: 1, max: 9 },
      { min: 3, max: 2 },
    ]) {
      expect(errorsOf({ players })).toEqual(["players must have 1 <= min <= max <= 8"]);
    }
  });

  it("checks the duration", () => {
    for (const durationMinutes of [0, 181, 2.5, "15"]) {
      expect(errorsOf({ durationMinutes })).toEqual([
        "durationMinutes must be a whole number from 1 to 180",
      ]);
    }
  });

  it("checks that the entry is an HTML file inside the game folder", () => {
    expect(errorsOf({ entry: "screen/main.html" })).toEqual([]);
    for (const entry of [
      "main.js",
      "/index.html",
      "../index.html",
      "https://evil.example/x.html",
    ]) {
      expect(errorsOf({ entry })).toHaveLength(1);
    }
  });

  it("refuses unknown and repeated values in the fixed lists", () => {
    expect(errorsOf({ components: ["button", "laser"] })).toEqual([
      'components: unknown value "laser", expected one of button, dpad, joystick, choice, text, touch, draw, motion, label, list, image, timer',
    ]);
    expect(errorsOf({ requires: ["headphones", "headphones"] })).toEqual([
      'requires: "headphones" is listed twice',
    ]);
    expect(errorsOf({ permissions: ["allow-same-origin"] })).toHaveLength(1);
    expect(errorsOf({ accessibility: "screen-reader" })).toEqual([
      "accessibility must be a list (use [] for none)",
    ]);
  });

  it("ties the motion component to the sensors", () => {
    expect(errorsOf({ components: ["motion"], sensors: ["gyroscope"] })).toEqual([]);
    expect(errorsOf({ components: ["motion"] })).toEqual([
      'components has "motion": list the sensors it reads in sensors',
    ]);
    expect(errorsOf({ sensors: ["accelerometer"] })).toEqual([
      'sensors is not empty: add "motion" to components to read them',
    ]);
  });

  it("checks the sound ids and files", () => {
    expect(errorsOf({ sounds: {} })).toEqual([]);
    expect(errorsOf({ sounds: [] })).toEqual([
      "sounds must be an object of sound id → file (use {} for none)",
    ]);
    expect(errorsOf({ sounds: { Hit: "hit.ogg", miss: "../miss.ogg" } })).toEqual([
      'sounds: id "Hit" must be lowercase letters, digits and dashes',
      'sounds.miss must be a file inside the game folder, like "sounds/hit.ogg"',
    ]);
  });

  it("returns every problem at once", () => {
    expect(errorsOf({ id: "Bad", version: "x", durationMinutes: 0 })).toHaveLength(3);
  });
});

describe("isGameFilePath", () => {
  it.each(["index.html", "sounds/hit.ogg", "a/b/c.png"])("accepts %j", (path) => {
    expect(isGameFilePath(path)).toBe(true);
  });

  it.each(["", "/index.html", "../x", "a/../b", "./a", "a//b", "a\\b", "C:/x", "https://x/y", 3])(
    "refuses %j",
    (path) => {
      expect(isGameFilePath(path)).toBe(false);
    }
  );
});

describe("satisfiesSdkRange", () => {
  it.each([
    ["1.2.0", "1.2.0", true],
    ["1.2.1", "1.2.0", false],
    ["1.2.5", "~1.2.0", true],
    ["1.3.0", "~1.2.0", false],
    ["1.1.9", "~1.2.0", false],
    ["1.9.0", "^1.2.0", true],
    ["1.2.0", "^1.2.0", true],
    ["1.1.0", "^1.2.0", false],
    ["2.0.0", "^1.2.0", false],
    ["0.1.4", "^0.1.0", true],
    ["0.2.0", "^0.1.0", false],
    ["0.0.3", "^0.0.3", true],
    ["0.0.4", "^0.0.3", false],
    ["1.0.0", "^x", false],
    ["latest", "^1.0.0", false],
  ])("%s in %s: %s", (version, range, expected) => {
    expect(satisfiesSdkRange(version, range)).toBe(expected);
  });
});
