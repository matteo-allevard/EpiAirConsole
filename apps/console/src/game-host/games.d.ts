// The game catalog, built from games/*/manifest.json by vite-plugins/games.ts.
declare module "virtual:byoc-games" {
  import type { GameManifest } from "@byoc/protocol";

  /** Valid games, sorted by name. */
  export const games: GameManifest[];
  /** Folders of games/ left out of the catalog, with the reasons. */
  export const rejected: { folder: string; errors: string[] }[];
}
