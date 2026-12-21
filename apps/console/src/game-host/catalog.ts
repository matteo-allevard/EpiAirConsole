import {
  parseManifest,
  satisfiesSdkRange,
  type AccessibilityFeature,
  type GameManifest,
  type Requirement,
} from "@byoc/protocol";

/** What the build found in one folder of `games/`. */
export interface GameFolder {
  /** Folder name under `games/`. */
  folder: string;
  /** Raw content of `manifest.json`, or null when the file is missing. */
  manifestText: string | null;
}

/** A folder of `games/` that stays out of the catalog, with the reasons, for the developer. */
export interface RejectedGame {
  folder: string;
  errors: string[];
}

/** A valid game in the catalog: its manifest plus the preview image URL (null when absent). */
export interface GameCatalogEntry extends GameManifest {
  preview: string | null;
}

export interface Catalog {
  /** Valid games, sorted by name. */
  games: GameCatalogEntry[];
  rejected: RejectedGame[];
}

export interface CatalogOptions {
  /** Version of `@byoc/sdk` the console speaks to. */
  sdkVersion: string;
  /** Whether a file exists, relative to the game's folder. */
  fileExists: (folder: string, file: string) => boolean;
}

function checkGame(
  { folder, manifestText }: GameFolder,
  { sdkVersion, fileExists }: CatalogOptions
): { manifest: GameManifest } | { errors: string[] } {
  if (manifestText === null) return { errors: ["no manifest.json in the folder"] };

  let json: unknown;
  try {
    json = JSON.parse(manifestText);
  } catch (error) {
    return { errors: [`manifest.json is not valid JSON: ${(error as Error).message}`] };
  }

  const result = parseManifest(json);
  if (!result.ok) return { errors: result.errors };

  const manifest = result.manifest;
  const errors: string[] = [];
  if (manifest.id !== folder) {
    errors.push(`id "${manifest.id}" must be the name of the folder, "${folder}"`);
  }
  if (!satisfiesSdkRange(sdkVersion, manifest.sdk)) {
    errors.push(`the game needs the SDK ${manifest.sdk}, the console provides ${sdkVersion}`);
  }
  if (!fileExists(folder, manifest.entry)) {
    errors.push(`entry "${manifest.entry}" does not exist`);
  }
  for (const [soundId, file] of Object.entries(manifest.sounds)) {
    if (!fileExists(folder, file)) errors.push(`sound "${soundId}": "${file}" does not exist`);
  }
  return errors.length > 0 ? { errors } : { manifest };
}

/**
 * Builds the game catalog from the folders of `games/` (ADR 0005 §3): adding a game is adding
 * its folder. A folder whose manifest is invalid stays out of the catalog.
 * ADR 0007: a `prez.png` next to the manifest is exposed as `preview`.
 */
export function buildCatalog(folders: readonly GameFolder[], options: CatalogOptions): Catalog {
  const games: GameCatalogEntry[] = [];
  const rejected: RejectedGame[] = [];
  for (const folder of folders) {
    const result = checkGame(folder, options);
    if ("manifest" in result) {
      const manifest = result.manifest;
      games.push({
        ...manifest,
        preview: options.fileExists(folder.folder, "prez.png")
          ? `/games/${encodeURIComponent(folder.folder)}/prez.png`
          : null,
      });
    } else {
      rejected.push({ folder: folder.folder, errors: result.errors });
    }
  }
  games.sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
  rejected.sort((a, b) => a.folder.localeCompare(b.folder));
  return { games, rejected };
}

/** The iframe sandbox of a game: scripts, plus only the permissions its manifest asks for. */
export function sandboxOf(manifest: Pick<GameManifest, "permissions">): string {
  return ["allow-scripts", ...manifest.permissions].join(" ");
}

/** Where the console serves the game's entry page. */
export function entryUrlOf(manifest: Pick<GameManifest, "id" | "entry">): string {
  return `/games/${encodeURIComponent(manifest.id)}/${manifest.entry}`;
}

/** How the catalog names what a game needs (E4-03). */
export const REQUIREMENT_LABELS: Record<Requirement, string> = {
  headphones: "Headphones",
  vibration: "Vibration",
  "motion-sensors": "Motion sensors",
};

/** How the catalog names the accessibility features of a game (E4-03). */
export const ACCESSIBILITY_LABELS: Record<AccessibilityFeature, string> = {
  "colour-blind": "Colour-blind friendly",
  "text-scale": "Larger text",
  "slow-mode": "Slow mode",
  subtitles: "Subtitles",
  "read-aloud": "Read aloud",
  "no-flashing": "No flashing",
  "reduced-motion": "Reduced motion",
  "screen-reader": "Screen reader",
};

/**
 * Why a game cannot start with this many players in the room, or null when it can
 * (ADR 0005 §4: between `players.min` and `players.max`).
 */
export function startBlockedReason(
  manifest: Pick<GameManifest, "players">,
  playerCount: number
): string | null {
  const { min, max } = manifest.players;
  const range = min === max ? `${min}` : `${min} to ${max}`;
  const inRoom = `${playerCount} ${playerCount === 1 ? "player" : "players"} in the room`;
  if (playerCount < min) return `Needs ${range} players: ${inRoom}.`;
  if (playerCount > max) return `For ${range} players: ${inRoom}.`;
  return null;
}
