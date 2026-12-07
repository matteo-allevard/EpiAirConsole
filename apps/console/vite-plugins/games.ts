// Everything the console needs from the games/ folder, without importing a file from it
// (ADR 0005 §3): the catalog, the dev server for the games, and their production build.
import fs from "node:fs";
import path from "node:path";
import { build, normalizePath, type Logger, type Plugin } from "vite";
import type { Catalog } from "../src/game-host/catalog";

type CatalogModule = typeof import("../src/game-host/catalog");
let catalogModule: Promise<CatalogModule> | undefined;

/**
 * Vite bundles its config with esbuild but leaves `@byoc/protocol` to Node, which cannot run its
 * TypeScript source. tsx loads the catalog module and the manifest validator it imports.
 */
function loadCatalogModule(): Promise<CatalogModule> {
  catalogModule ??= import("tsx/esm/api").then(({ tsImport }) =>
    tsImport("../src/game-host/catalog.ts", import.meta.url)
  );
  return catalogModule;
}

/** The console imports the catalog from this module. Its types are in src/game-host/games.d.ts. */
const MODULE_ID = "virtual:byoc-games";
const RESOLVED_ID = `\0${MODULE_ID}`;

interface GamesOptions {
  /** Absolute path of the games/ folder. */
  gamesDir: string;
  /** Version of `@byoc/sdk` the console speaks to. */
  sdkVersion: string;
}

/** Reads every folder of games/ and checks its manifest. */
export async function readCatalog({ gamesDir, sdkVersion }: GamesOptions): Promise<Catalog> {
  const { buildCatalog } = await loadCatalogModule();
  const folders = fs.existsSync(gamesDir)
    ? fs
        .readdirSync(gamesDir, { withFileTypes: true })
        .filter((entry) => entry.isDirectory() && !entry.name.startsWith("."))
        .map((entry) => entry.name)
    : [];
  return buildCatalog(
    folders.map((folder) => {
      const file = path.join(gamesDir, folder, "manifest.json");
      return { folder, manifestText: fs.existsSync(file) ? fs.readFileSync(file, "utf8") : null };
    }),
    {
      sdkVersion,
      fileExists: (folder, file) =>
        fs.statSync(path.join(gamesDir, folder, file), { throwIfNoEntry: false })?.isFile() ??
        false,
    }
  );
}

function reportRejected(catalog: Catalog, logger: Logger): void {
  for (const { folder, errors } of catalog.rejected) {
    logger.warn(
      `[games] games/${folder} is not in the catalog:\n${errors.map((error) => `  - ${error}`).join("\n")}`
    );
  }
}

export function byocGames(options: GamesOptions): Plugin {
  const { gamesDir } = options;
  let catalog: Catalog = { games: [], rejected: [] };
  let outDir = "";
  let isBuild = false;

  return {
    name: "byoc:games",

    async configResolved(config) {
      isBuild = config.command === "build";
      outDir = path.resolve(config.root, config.build.outDir);
      catalog = await readCatalog(options);
      reportRejected(catalog, config.logger);
    },

    resolveId(id) {
      return id === MODULE_ID ? RESOLVED_ID : undefined;
    },

    load(id) {
      if (id !== RESOLVED_ID) return undefined;
      return [
        `export const games = ${JSON.stringify(catalog.games)};`,
        `export const rejected = ${JSON.stringify(catalog.rejected)};`,
      ].join("\n");
    },

    configureServer(server) {
      // Serves games/<id>/... at /games/<id>/..., compiled by Vite like the console.
      server.middlewares.use((req, _res, next) => {
        if (req.url?.startsWith("/games/")) {
          const file = path.join(gamesDir, decodeURIComponent(req.url.slice("/games/".length)));
          // path.join resolves "..": refuse anything that would leave the games folder.
          if (file.startsWith(gamesDir + path.sep)) req.url = `/@fs/${normalizePath(file)}`;
        }
        next();
      });

      // Adding, removing or editing a game updates the catalog without restarting the server.
      server.watcher.add(gamesDir);
      const refresh = async (file: string) => {
        if (!file.startsWith(gamesDir + path.sep)) return;
        const next = await readCatalog(options);
        if (JSON.stringify(next) === JSON.stringify(catalog)) return;
        catalog = next;
        reportRejected(catalog, server.config.logger);
        const module = server.moduleGraph.getModuleById(RESOLVED_ID);
        if (module) server.moduleGraph.invalidateModule(module);
        server.ws.send({ type: "full-reload" });
      };
      for (const event of ["add", "change", "unlink", "addDir", "unlinkDir"] as const) {
        server.watcher.on(event, (file: string) => void refresh(file));
      }
    },

    // Production: each game of the catalog is built on its own into dist/games/<id>/.
    async closeBundle() {
      if (!isBuild) return;
      for (const manifest of catalog.games) {
        const gameDir = path.join(gamesDir, manifest.id);
        const gameOutDir = path.join(outDir, "games", manifest.id);
        await build({
          configFile: false,
          root: gameDir,
          base: `/games/${manifest.id}/`,
          logLevel: "warn",
          build: {
            // Same language level as the TypeScript code: games may use top-level await.
            target: "es2022",
            outDir: gameOutDir,
            emptyOutDir: true,
            rollupOptions: { input: path.join(gameDir, manifest.entry) },
          },
        });
        // The phones load the sounds by their path in the manifest, so keep them as they are.
        for (const file of Object.values(manifest.sounds)) {
          const target = path.join(gameOutDir, file);
          fs.mkdirSync(path.dirname(target), { recursive: true });
          fs.copyFileSync(path.join(gameDir, file), target);
        }
      }
    },
  };
}
