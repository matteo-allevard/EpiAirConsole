declare module "virtual:byoc-games" {
  import type { GameManifest } from "@byoc/protocol";

  export interface GameCatalogEntry extends GameManifest {
    preview: string | null;
  }

  export const games: GameCatalogEntry[];
  export const rejected: { folder: string; errors: string[] }[];
}
