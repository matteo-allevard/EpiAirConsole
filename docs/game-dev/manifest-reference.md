# Game manifest reference

Every game has a `manifest.json` at the root of its folder. It tells the platform what the game is, who can play it and what it needs. **Adding a game is adding its folder to `games/`:** the console finds the manifest, checks it and puts the game in its catalog. No platform code changes.

The format is decided in [ADR 0005](../adr/0005-sdk-architecture.md) §4. The schema and its validator are in `@byoc/protocol` (`packages/protocol/manifest.ts`).

## Example

```json
{
  "manifestVersion": 1,
  "id": "aetherhold",
  "name": "Aetherhold",
  "version": "0.1.0",
  "sdk": "^0.1.0",
  "description": "Turn-based asymmetric tower defense, 1 vs 1.",
  "players": { "min": 2, "max": 2 },
  "durationMinutes": 15,
  "entry": "index.html",
  "components": ["button", "label", "choice", "list", "timer"],
  "sensors": [],
  "requires": [],
  "permissions": [],
  "sounds": { "hit": "sounds/hit.ogg" },
  "accessibility": ["colour-blind", "slow-mode", "reduced-motion", "no-flashing", "screen-reader"]
}
```

## Fields

Every field is required. A field the platform does not know makes the manifest invalid, so a typo (`"player"` instead of `"players"`) never goes unnoticed.

| Field | Rule | Use |
| --- | --- | --- |
| `manifestVersion` | `1` | Format of this file |
| `id` | Lowercase letters, digits and dashes, at most 40 characters. **Same as the folder name** | Identifies the game; the console serves it under `/games/<id>/` |
| `name` | 1 to 40 characters | Shown in the catalog and read by screen readers |
| `version` | `major.minor.patch`, like `1.0.0` | Version of your game |
| `sdk` | `1.2.0` (exactly), `~1.2.0` (same minor) or `^1.2.0` (same major; same minor below `1.0.0`) | SDK versions your game works with. The console leaves the game out if it does not provide one of them |
| `description` | 1 to 280 characters | Shown in the catalog |
| `players` | `{ "min": 1 to 8, "max": min to 8 }` | The host can only start the game with that many connected players |
| `durationMinutes` | Whole number from 1 to 180 | Usual length of a game, shown in the catalog |
| `entry` | An `.html` file inside the game folder | The page loaded in the iframe |
| `components` | List, values below | Controller components your layouts use |
| `sensors` | List, values below | Phone sensors your game reads |
| `requires` | List, values below | What a player needs, shown in the catalog |
| `permissions` | List, values below | Extra iframe permissions |
| `sounds` | `{ "<sound id>": "<file>" }`, ids in lowercase letters, digits and dashes | Sounds the phones preload, to play them without delay |
| `accessibility` | List, values below | Accessibility features your game supports, shown in the catalog |

Paths (`entry`, `sounds`) are relative to the game folder, with `/`: `sounds/hit.ogg`. A path that starts with `/`, contains `..` or `\`, or is a URL is refused. The files must exist.

Lists take values from fixed lists, without repeats. Use `[]` for none, and `{}` for no sounds.

| List | Values |
| --- | --- |
| `components` | `button`, `dpad`, `joystick`, `choice`, `text`, `touch`, `draw`, `motion`, `label`, `list`, `image`, `timer` |
| `sensors` | `gyroscope`, `accelerometer` |
| `requires` | `headphones`, `vibration`, `motion-sensors` |
| `permissions` | `allow-pointer-lock` |
| `accessibility` | `colour-blind`, `text-scale`, `slow-mode`, `subtitles`, `read-aloud`, `no-flashing`, `reduced-motion`, `screen-reader` |

Sensors are read through the `motion` component: list `motion` in `components` if and only if `sensors` is not empty.

The iframe always gets `sandbox="allow-scripts"`, plus the `permissions` you list. It never gets `allow-same-origin`: your game cannot reach the console's storage, cookies or page. A new permission or list value is added to `@byoc/protocol` through an amendment of ADR 0005.

## When a manifest is invalid

The console reads every folder of `games/` when it starts (and again whenever a file of `games/` changes during `npm run dev`). A folder whose manifest is missing or invalid stays out of the catalog; the other games are not affected.

The console tells you why, with every problem at once:

- in the terminal of `npm run dev` or `npm run build`:

  ```
  [games] games/my-game is not in the catalog:
    - players must have 1 <= min <= max <= 8
    - components: unknown value "laser", expected one of button, dpad, ...
  ```

- on the preview page <http://localhost:5173/dev/game-host>, under "Not in the catalog".

## How a game is built and served

- **Development** (`npm run dev`): the console's Vite server serves `games/<id>/` at `/games/<id>/` and compiles TypeScript on the fly. Edit your game and the iframe reloads.
- **Production** (`npm run build -w @byoc/console`): the console builds each game of the catalog with Vite, from its `entry` page, into `dist/games/<id>/`. Files in the game's `public/` folder and the `sounds` of the manifest are copied as they are. Games are built for ES2022, so top-level `await connect()` works.

The game's page has the origin `"null"` (no `allow-same-origin`), so loading its scripts and sounds are cross-origin requests: the console sends `Access-Control-Allow-Origin: *` for `/games/*` (in `render.yaml` online, in `vite.config.ts` in development).

## Try it

1. Copy `games/sdk-test/` to `games/my-game/`.
2. In `manifest.json`, set `"id": "my-game"` and your own name and description. In `package.json`, set `"name": "@byoc/game-my-game"`, then run `npm install`.
3. `npm run dev`, open <http://localhost:5173/dev/game-host> and pick your game in the list.
