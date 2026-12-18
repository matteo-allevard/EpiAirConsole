# ADR 0007: Game folder structure and preview

- **Status:** Proposed
- **Date:** 2026-12-15
- **Deciders:** NeonCast team
- **Related:** [ADR 0005](0005-sdk-architecture.md) (SDK and game contract), [ADR 0002](0002-game-isolation-iframe.md) (game isolation), `docs/game-dev/manifest-reference.md`

## Context

ADR 0005 defines the manifest schema and the SDK contract. It tells a developer what fields to put in `manifest.json` and what the iframe gets from the SDK. It does not specify how a game folder is laid out on disk, how the catalog finds the preview image, or what files are required.

With multiple games now available (ECHO, The Pyramid, Aetherhold, plus community games), the folder layout must be standardized so that:

1. A new game is just a folder with known files — no platform config, no registration step.
2. The catalog can render rich cards (name, description, image, player count) for any game without per-game code.
3. A developer can browse the repository and understand what a game is at a glance.

## Decision

### Required files

```text
games/<id>/
├── manifest.json # required — contract with the platform (ADR 0005 §4)
└── index.html    # required — entry point loaded in the iframe
```

`<id>` matches the `id` field in `manifest.json` (lowercase, digits, dashes). The folder name and the manifest id must match.

### Optional files

```text
games/<id>/
├── prez.png      # optional — card image, square 512×512 or larger
├── README.md     # optional — long description for the detail page
├── src/          # optional — TypeScript source
└── ...
```

### Preview image

The catalog renders a card per game. The card shows:

- `manifest.name` (title)
- `manifest.description` (one line, truncated)
- `manifest.players` (2–5 players)
- `manifest.durationMinutes`
- `manifest.accessibility` (icons or badges)

If `games/<id>/prez.png` exists, the card shows it as the thumbnail. If absent, the card shows a placeholder (the game's name on a colored tile).

**No manifest field is added for the preview.** The convention is: file `prez.png` in the game folder → served at `/games/<id>/prez.png` → listed as `preview` in the catalog entry. This keeps the manifest clean and lets artists drop an image without editing JSON.

### Serving

The Vite plugin `byocGames` scans `games/*/manifest.json` at dev and build time:

- Validates each manifest with `parseManifest` from `@byoc/protocol`
- Checks for `prez.png` next to the manifest; if present, adds `preview: "/games/<id>/prez.png"` to the catalog entry
- Serves the whole game folder under `/games/<id>/` with CORS `*` (cross-origin assets for the iframe)

### README (optional)

If `games/<id>/README.md` exists, it is served at `/games/<id>/README.md`. The detail page (future work) can render it as Markdown.

### What the platform does NOT do

- No manifest field for preview, no registration, no catalog config.
- No platform code changes to add a game: drop the folder, reload the catalog (dev) or redeploy (prod).
- No dependency on a game's internal structure. The platform only reads `manifest.json`, `index.html`, and `prez.png`.

## Consequences

**Easier:** adding a game is a folder. A developer copies `games/sdk-test/` or `games/echo/`, renames the folder, edits the manifest, and is done. The catalog picks it up automatically. Images are dropped next to the manifest without editing JSON.

**Harder:** no mechanism to customize the card beyond the standard fields. If a game wants a custom layout (e.g. a wide banner instead of a square), it must wait for a future extension. This is acceptable for now — a square thumbnail fits all current games.

**Neutral:** the preview is optional. Games without a `prez.png` still appear in the catalog with a placeholder. Adding a preview later does not require republishing the game.
