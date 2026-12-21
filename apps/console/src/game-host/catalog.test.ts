import { describe, expect, it } from "vitest";
import { ACCESSIBILITY_FEATURES, REQUIREMENTS, type GameManifest } from "@byoc/protocol";
import {
  ACCESSIBILITY_LABELS,
  REQUIREMENT_LABELS,
  buildCatalog,
  entryUrlOf,
  sandboxOf,
  startBlockedReason,
  type CatalogOptions,
} from "./catalog";

function manifestOf(id: string, changes: Partial<GameManifest> = {}): GameManifest {
  return {
    manifestVersion: 1,
    id,
    name: id.toUpperCase(),
    version: "1.0.0",
    sdk: "^0.1.0",
    description: "A game.",
    players: { min: 1, max: 4 },
    durationMinutes: 5,
    entry: "index.html",
    components: ["button"],
    sensors: [],
    requires: [],
    permissions: [],
    sounds: {},
    accessibility: [],
    ...changes,
  };
}

const files = new Set(["echo/index.html", "pyramid/index.html", "pyramid/sounds/flip.ogg"]);
const options: CatalogOptions = {
  sdkVersion: "0.1.2",
  fileExists: (folder, file) => files.has(`${folder}/${file}`),
};

function folderOf(manifest: GameManifest, folder = manifest.id) {
  return { folder, manifestText: JSON.stringify(manifest) };
}

describe("buildCatalog", () => {
  it("keeps the valid games, sorted by name", () => {
    const pyramid = manifestOf("pyramid", {
      name: "The Pyramid",
      sounds: { flip: "sounds/flip.ogg" },
    });
    const echo = manifestOf("echo", { name: "ECHO" });
    expect(buildCatalog([folderOf(pyramid), folderOf(echo)], options)).toEqual({
      games: [
        { ...echo, preview: null },
        { ...pyramid, preview: null },
      ],
      rejected: [],
    });
  });

  it("explains why each other folder stays out", () => {
    const catalog = buildCatalog(
      [
        { folder: "notes", manifestText: null },
        { folder: "broken", manifestText: "{ name: " },
        folderOf(manifestOf("echo", { id: "Echo" }), "echo"),
        folderOf(manifestOf("echo"), "echo-2"),
        folderOf(manifestOf("echo", { sdk: "^1.0.0" })),
        folderOf(manifestOf("pyramid", { entry: "main.html", sounds: { hit: "hit.ogg" } })),
      ],
      options
    );
    expect(catalog.games).toEqual([]);
    expect(catalog.rejected.map(({ folder }) => folder)).toEqual([
      "broken",
      "echo",
      "echo",
      "echo-2",
      "notes",
      "pyramid",
    ]);
    const errors = Object.fromEntries(
      catalog.rejected.map(({ folder, errors }) => [folder, errors])
    );
    expect(errors.notes).toEqual(["no manifest.json in the folder"]);
    expect(errors.broken?.[0]).toMatch(/^manifest.json is not valid JSON: /);
    expect(errors["echo-2"]).toEqual([
      'id "echo" must be the name of the folder, "echo-2"',
      'entry "index.html" does not exist',
    ]);
    expect(errors.pyramid).toEqual([
      'entry "main.html" does not exist',
      'sound "hit": "hit.ogg" does not exist',
    ]);
    expect(catalog.rejected.flatMap(({ errors }) => errors)).toContain(
      "the game needs the SDK ^1.0.0, the console provides 0.1.2"
    );
  });
});

describe("sandboxOf", () => {
  it("only adds the permissions the manifest asks for", () => {
    expect(sandboxOf({ permissions: [] })).toBe("allow-scripts");
    expect(sandboxOf({ permissions: ["allow-pointer-lock"] })).toBe(
      "allow-scripts allow-pointer-lock"
    );
  });
});

describe("entryUrlOf", () => {
  it("serves the entry page under /games/<id>/", () => {
    expect(entryUrlOf({ id: "echo", entry: "screen/index.html" })).toBe(
      "/games/echo/screen/index.html"
    );
  });
});

describe("startBlockedReason", () => {
  it("lets a game start between its minimum and maximum players", () => {
    expect(startBlockedReason({ players: { min: 2, max: 5 } }, 2)).toBeNull();
    expect(startBlockedReason({ players: { min: 2, max: 5 } }, 5)).toBeNull();
  });

  it("says how many players the game needs and how many are in the room", () => {
    expect(startBlockedReason({ players: { min: 2, max: 5 } }, 1)).toBe(
      "Needs 2 to 5 players: 1 player in the room."
    );
    expect(startBlockedReason({ players: { min: 2, max: 2 } }, 3)).toBe(
      "For 2 players: 3 players in the room."
    );
  });
});

describe("catalog labels", () => {
  it("names every requirement and accessibility feature a manifest may list", () => {
    expect(Object.keys(REQUIREMENT_LABELS).sort()).toEqual([...REQUIREMENTS].sort());
    expect(Object.keys(ACCESSIBILITY_LABELS).sort()).toEqual([...ACCESSIBILITY_FEATURES].sort());
  });
});
