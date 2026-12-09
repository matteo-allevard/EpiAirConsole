// The game manifest: what a game tells the platform about itself (games/<id>/manifest.json).
// See docs/adr/0005-sdk-architecture.md, section 4, and docs/game-dev/manifest-reference.md.

/** The only manifest format the platform reads today. */
export const MANIFEST_VERSION = 1;

/** A room never has more players than this, so neither does a game. */
export const MAX_GAME_PLAYERS = 8;

/** Controller components a game may put in a layout (ADR 0005 §5). */
export const CONTROLLER_COMPONENTS = [
  "button",
  "dpad",
  "joystick",
  "choice",
  "text",
  "touch",
  "draw",
  "motion",
  "label",
  "list",
  "image",
  "timer",
] as const;

/** Phone sensors a game may read, through the `motion` component. */
export const SENSORS = ["gyroscope", "accelerometer"] as const;

/** What a player needs to enjoy the game. Shown in the catalog. */
export const REQUIREMENTS = ["headphones", "vibration", "motion-sensors"] as const;

/**
 * Sandbox permissions a game may ask for, on top of `allow-scripts`.
 * Never `allow-same-origin`: the game must not reach the console's storage, cookies or DOM.
 */
export const IFRAME_PERMISSIONS = ["allow-pointer-lock"] as const;

/** Accessibility features a game supports. Shown in the catalog. */
export const ACCESSIBILITY_FEATURES = [
  "colour-blind",
  "text-scale",
  "slow-mode",
  "subtitles",
  "read-aloud",
  "no-flashing",
  "reduced-motion",
  "screen-reader",
] as const;

export type ControllerComponent = (typeof CONTROLLER_COMPONENTS)[number];
export type Sensor = (typeof SENSORS)[number];
export type Requirement = (typeof REQUIREMENTS)[number];
export type IframePermission = (typeof IFRAME_PERMISSIONS)[number];
export type AccessibilityFeature = (typeof ACCESSIBILITY_FEATURES)[number];

export interface GameManifest {
  manifestVersion: typeof MANIFEST_VERSION;
  /** Lowercase letters, digits and dashes. Also the name of the game's folder. */
  id: string;
  name: string;
  /** Version of the game, `major.minor.patch`. */
  version: string;
  /** SDK versions the game works with: `1.2.0`, `^1.2.0` or `~1.2.0`. */
  sdk: string;
  description: string;
  players: { min: number; max: number };
  /** Usual length of a game, in minutes. */
  durationMinutes: number;
  /** Page loaded in the iframe, relative to the game's folder. */
  entry: string;
  components: ControllerComponent[];
  sensors: Sensor[];
  requires: Requirement[];
  permissions: IframePermission[];
  /** Sound id → file, relative to the game's folder. The phones preload them. */
  sounds: Record<string, string>;
  accessibility: AccessibilityFeature[];
}

export type ManifestResult = { ok: true; manifest: GameManifest } | { ok: false; errors: string[] };

const FIELDS = [
  "manifestVersion",
  "id",
  "name",
  "version",
  "sdk",
  "description",
  "players",
  "durationMinutes",
  "entry",
  "components",
  "sensors",
  "requires",
  "permissions",
  "sounds",
  "accessibility",
] as const;

const ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const VERSION_PATTERN = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
const MAX_ID_LENGTH = 40;
const MAX_NAME_LENGTH = 40;
const MAX_DESCRIPTION_LENGTH = 280;
const MAX_DURATION_MINUTES = 180;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value);
}

/**
 * A path inside the game's folder: relative, with forward slashes, never going up.
 * `sounds/hit.ogg` is fine; `/hit.ogg`, `../hit.ogg`, `C:\hit.ogg` and `https://…` are not.
 */
export function isGameFilePath(value: unknown): value is string {
  if (typeof value !== "string" || value === "" || value.includes("\\")) return false;
  if (value.startsWith("/") || /^[a-z][a-z0-9+.-]*:/i.test(value)) return false;
  return value.split("/").every((part) => part !== "" && part !== "." && part !== "..");
}

function parseVersion(value: string): [number, number, number] | null {
  const match = VERSION_PATTERN.exec(value);
  return match ? [Number(match[1]), Number(match[2]), Number(match[3])] : null;
}

function isSdkRange(value: string): boolean {
  return parseVersion(value.replace(/^[\^~]/, "")) !== null;
}

/**
 * Whether `version` is in `range`, with npm's rules for the three forms a manifest accepts:
 * `1.2.0` (exactly), `~1.2.0` (same minor) and `^1.2.0` (same major, or same minor below 1.0.0).
 */
export function satisfiesSdkRange(version: string, range: string): boolean {
  const actual = parseVersion(version);
  const operator = range.startsWith("^") || range.startsWith("~") ? range.charAt(0) : "";
  const wanted = parseVersion(range.slice(operator.length));
  if (!actual || !wanted) return false;

  const [major, minor, patch] = actual;
  const [wantedMajor, wantedMinor, wantedPatch] = wanted;
  const notBelow =
    major !== wantedMajor
      ? major > wantedMajor
      : minor !== wantedMinor
        ? minor > wantedMinor
        : patch >= wantedPatch;

  if (operator === "")
    return major === wantedMajor && minor === wantedMinor && patch === wantedPatch;
  if (!notBelow || major !== wantedMajor) return false;
  if (operator === "~" || wantedMajor === 0) {
    // ^0.0.3 only accepts 0.0.3: below 0.1.0, every patch may break.
    return (
      minor === wantedMinor && (operator === "~" || wantedMinor !== 0 || patch === wantedPatch)
    );
  }
  return true;
}

function checkList<T extends string>(
  manifest: Record<string, unknown>,
  field: string,
  allowed: readonly T[],
  errors: string[]
): void {
  const value = manifest[field];
  if (!Array.isArray(value)) {
    errors.push(`${field} must be a list (use [] for none)`);
    return;
  }
  const seen = new Set<unknown>();
  for (const item of value) {
    if (!allowed.includes(item as T)) {
      errors.push(
        `${field}: unknown value ${JSON.stringify(item)}, expected one of ${allowed.join(", ")}`
      );
    } else if (seen.has(item)) {
      errors.push(`${field}: ${JSON.stringify(item)} is listed twice`);
    }
    seen.add(item);
  }
}

function checkText(
  manifest: Record<string, unknown>,
  field: string,
  maxLength: number,
  errors: string[]
): void {
  const value = manifest[field];
  if (typeof value !== "string" || value.trim() === "") {
    errors.push(`${field} must be a non-empty string`);
  } else if (value.length > maxLength) {
    errors.push(`${field} must be at most ${maxLength} characters`);
  }
}

/**
 * Checks a parsed `manifest.json`. Returns every problem at once, so that a developer can fix
 * them in one go. An invalid manifest keeps the game out of the catalog.
 */
export function parseManifest(value: unknown): ManifestResult {
  if (!isRecord(value)) return { ok: false, errors: ["the manifest must be a JSON object"] };
  const errors: string[] = [];

  for (const field of FIELDS) {
    if (!(field in value)) errors.push(`missing field "${field}"`);
  }
  for (const field of Object.keys(value)) {
    if (!(FIELDS as readonly string[]).includes(field)) errors.push(`unknown field "${field}"`);
  }
  // Report the missing and unknown fields alone: checking the others would only repeat them.
  if (errors.length > 0) return { ok: false, errors };

  if (value.manifestVersion !== MANIFEST_VERSION) {
    errors.push(`manifestVersion must be ${MANIFEST_VERSION}`);
  }

  const id = value.id;
  if (typeof id !== "string" || !ID_PATTERN.test(id) || id.length > MAX_ID_LENGTH) {
    errors.push(
      `id must be lowercase letters, digits and dashes, at most ${MAX_ID_LENGTH} characters (like "my-game")`
    );
  }

  checkText(value, "name", MAX_NAME_LENGTH, errors);
  checkText(value, "description", MAX_DESCRIPTION_LENGTH, errors);

  if (typeof value.version !== "string" || !parseVersion(value.version)) {
    errors.push('version must be "major.minor.patch", like "1.0.0"');
  }
  if (typeof value.sdk !== "string" || !isSdkRange(value.sdk)) {
    errors.push('sdk must be a version or a range like "^1.0.0" or "~1.0.0"');
  }

  const players = value.players;
  if (!isRecord(players) || !isInteger(players.min) || !isInteger(players.max)) {
    errors.push("players must be { min, max } with whole numbers");
  } else if (players.min < 1 || players.max > MAX_GAME_PLAYERS || players.min > players.max) {
    errors.push(`players must have 1 <= min <= max <= ${MAX_GAME_PLAYERS}`);
  }

  const duration = value.durationMinutes;
  if (!isInteger(duration) || duration < 1 || duration > MAX_DURATION_MINUTES) {
    errors.push(`durationMinutes must be a whole number from 1 to ${MAX_DURATION_MINUTES}`);
  }

  if (!isGameFilePath(value.entry) || !/\.html?$/.test(value.entry)) {
    errors.push('entry must be an HTML file inside the game folder, like "index.html"');
  }

  checkList(value, "components", CONTROLLER_COMPONENTS, errors);
  checkList(value, "sensors", SENSORS, errors);
  checkList(value, "requires", REQUIREMENTS, errors);
  checkList(value, "permissions", IFRAME_PERMISSIONS, errors);
  checkList(value, "accessibility", ACCESSIBILITY_FEATURES, errors);

  // A sensor is read through the motion component, and the motion component needs a sensor.
  const components = Array.isArray(value.components) ? value.components : [];
  const sensors = Array.isArray(value.sensors) ? value.sensors : [];
  if (components.includes("motion") && sensors.length === 0) {
    errors.push('components has "motion": list the sensors it reads in sensors');
  }
  if (sensors.length > 0 && !components.includes("motion")) {
    errors.push('sensors is not empty: add "motion" to components to read them');
  }

  const sounds = value.sounds;
  if (!isRecord(sounds)) {
    errors.push("sounds must be an object of sound id → file (use {} for none)");
  } else {
    for (const [soundId, file] of Object.entries(sounds)) {
      if (!ID_PATTERN.test(soundId)) {
        errors.push(`sounds: id "${soundId}" must be lowercase letters, digits and dashes`);
      }
      if (!isGameFilePath(file)) {
        errors.push(
          `sounds.${soundId} must be a file inside the game folder, like "sounds/hit.ogg"`
        );
      }
    }
  }

  return errors.length > 0
    ? { ok: false, errors }
    : { ok: true, manifest: value as unknown as GameManifest };
}
