# ADR 0005: SDK architecture and game contract

- **Status:** Accepted
- **Date:** 2026-12-02
- **Deciders:** Clément, Mattéo, Samuel
- **Related:** [ADR 0001](0001-typescript-monorepo-stack.md) (stack), [ADR 0002](0002-game-isolation-iframe.md) (games in sandboxed iframes), [ADR 0003](0003-english-only.md) (English), [`dependency-rules.md`](../architecture/dependency-rules.md), [`game-dev/README.md`](../game-dev/README.md)

## Context

The subject asks for a public SDK: any developer must be able to add a game without touching the platform code. Epic E7 depends on it, and so do the three games (ECHO, The Pyramid, Aetherhold), the controller components (E6) and the developer mode (E7-01).

What the SDK must cover, from the backlog and the game concepts:

| Need | Stories |
| --- | --- |
| Know the players, their pseudo and avatar, and when they join or leave | E7-02 |
| Receive each player's actions (buttons, joystick, sensors, text, drawing) | E7-03, E5-04, E6-01 to E6-04 |
| Describe the game in a manifest, so that adding a game is dropping a folder | E7-04, E4-03 |
| Start, pause, turns, scores, achievements, end | E7-05, E11-03 |
| Show something to one player only, vibrate one phone only | E7-06 |
| Stop a game that crashes or freezes, without losing the room | E7-07, E4-05 |
| Read the accessibility options chosen by the players | E7-08 |
| Describe the phone's controller, and change it during the game | E6-01 to E6-05 |
| Play a sound on one phone (ECHO's private echoes) | `docs/game-dev/echo.md` §10 |

Constraints:

- Under 100 ms from a press on the phone to the reaction on screen, on a local network (E3-03).
- The server validates every action and rate-limits each player (E3-08, E3-09).
- The controller stays accessible whatever the game: screen reader labels, 44 × 44 px targets, a touch alternative for every sensor (E5-05, E6-01).
- A feature must be added live with the SDK alone at the defense (E7-09).
- Three people, about eight weeks before v1.0.

What exists today:

- `packages/sdk/` is listed in `tree.md` and `dependency-rules.md`, but it does not exist: there is no SDK code yet.
- `apps/server/src/sdk/` appears in `tree.md`, with no documented role.
- `docs/technical/architecture.md` lists a `packages/controller-ui` package that exists nowhere else.
- The three game concepts already call SDK primitives that have no signature (`showController`, `onInput`, `sendPrivate`, `playAudio`, `haptic`, `duck`, lifecycle hooks).
- The repository disagrees with itself on **where a game runs**. ADR 0002 (accepted) runs each game in a sandboxed iframe on the console, talking through `postMessage`. `tree.md` and `dependency-rules.md` describe games that the **server** loads, that reach the SDK "through the WebSocket protocol", and that may be written in Python.

This ADR settles these points and fixes the contract the three games and the platform will be built against.

## Options considered

The main question is **where the game logic runs**, because it decides what the SDK is.

### Option A: the game runs in the console iframe, the phone shows platform components

The game is a static web page, loaded in a sandboxed iframe on the console (ADR 0002). It imports `@byoc/sdk`, which talks to the console through `postMessage`. The game describes each player's controller in JSON; the controller app draws it with the platform's own components. The server relays messages and validates them; it never runs game code.

- Pros: matches ADR 0002; the game draws directly where it is shown, with any library; the server never executes third-party code; every controller is accessible because the platform draws it; the developer mode simulator can draw the same JSON layouts; editing a game live in the browser is easy (E7-09).
- Cons: the game state lives in the console tab, so reloading the console ends the game (the room survives); hidden information (hands, roles) exists in the console's memory, so the console must be trusted; a game cannot invent its own phone interface beyond the platform components.

### Option B: the game runs on the server, the console only draws

Each room runs its game engine in the Node.js server. The engine sends the state to the console, which draws it, and to the phones.

- Pros: full server authority; the game survives a console reload; hidden information never leaves the server.
- Cons: contradicts ADR 0002; running third-party code safely in Node.js needs a real sandbox (`vm` is not a security boundary); logic and drawing are split, so each game needs a server part and a client part and a state protocol between them; every room's game uses the CPU of our single Render instance; a crash or an infinite loop in one game can block every room.

### Option C: each game ships a screen page and its own controller page

Like Option A on the console, but the game also ships an HTML page loaded in an iframe on each phone.

- Pros: total freedom on the phone (custom drawing, local audio processing).
- Cons: each game must redo controller accessibility, and nothing prevents regressions (E5-05); the simulator cannot be generic; phones download game code at each controller change; two pages to keep in sync per game.

## Decision

We choose **Option A**: the game runs in a sandboxed iframe on the console, it is the authority on the game rules, the phones show controllers described in JSON and drawn by the platform, and the server is a validating relay.

The cons are acceptable for a living-room console: the console is the host's own screen, and players only interact through their phones. A console reload brings everyone back to the lobby with the room intact, which E4-05 already requires for a crash.

### 1. Runtime model

```
 Phone (controller app)       Server                    Console (TV)              Game (sandboxed iframe)
 draws the JSON layout  <──>  relays, validates,  <──>  game host bridge  <──>    game code + @byoc/sdk
 sends inputs                 rate-limits, filters      runs the iframe,
 plays sounds, vibrates       keeps each player's       heartbeat, catalog
                              current layout
          Socket.IO                       Socket.IO                  postMessage
```

- **Phone → game:** an input travels phone → server (validation) → console → iframe. `postMessage` costs well under 1 ms, so the path has the same network hops as Option B.
- **Game → phone:** the game sends a layout, a layout update or feedback for one player, several or all. The server forwards it only to the sockets of the targeted players. A message for one player never reaches another phone: this is how private messages work (E7-06).
- **What the server checks** on each input: the sender belongs to the room; the component exists in the layout the game last sent to this player and is not disabled; the value matches the component type (see §5); the player is under the rate limit. Anything else is rejected and logged (E3-08, E3-09).
- **Turns without game knowledge:** when it is not a player's turn, the game disables or removes their buttons, and the server rejects presses on them. The server enforces turns without knowing the rules of any game.
- **What the server keeps:** each player's current layout, so that a phone that reconnects gets its controller back without asking the game (E3-04, E5-03). The server keeps no game state.

### 2. Packages

| Package | Role | Changes |
| --- | --- | --- |
| `packages/protocol` (`@byoc/protocol`) | Every message type, the controller layout schema and the manifest schema, as types and pure validators. The single source of truth: the SDK re-exports the public subset, the apps import the full set | Add `game.ts`, `controller.ts`, `manifest.ts` |
| `packages/sdk` (`@byoc/sdk`) | The public game API. One entry point, used by the game inside the iframe. Framework-agnostic, no dependency except `@byoc/protocol` | New package |
| `packages/ui` (`@byoc/ui`) | The React controller components that draw a layout, under `src/controller/` | Add the components in E6 |
| `apps/console` | The game host: loads the iframe, relays messages, heartbeat, catalog | Add `src/game-host/` |
| `apps/server` | The relay: routing to players, validation, rate limit, current layouts | Add `src/games/` |

The SDK makes no network call and never touches the console directly: it talks to the platform through a single `Bridge` object, a `postMessage` wrapper in production. Tests and the developer mode inject another bridge, so a game's logic can be unit-tested without a console (E8-06, E9-06, E10-06).

There is **no controller-side SDK** for game developers: the game describes the phone from the console side, and the controller app is platform code. `packages/controller-ui` is dropped. The server never imports `@byoc/sdk` nor any game.

### 3. A game is a static web page

```
games/<id>/
├── manifest.json   # the contract with the platform
├── index.html      # entry point loaded in the iframe
└── ...             # built JavaScript, images, sounds
```

A game may use any language that compiles to JavaScript or WebAssembly, and any drawing library (the choice for our three games is [ADR 0006](0006-games-in-typescript-no-engine.md)). At build time, the console reads every `games/*/manifest.json`, validates it, and builds the catalog. Adding a game means adding its folder: no platform code changes (E7-04).

The console serves each game under `/games/<id>/`. The iframe gets `sandbox="allow-scripts"` plus only the permissions listed in the manifest's `permissions` field. Phones load the game's sounds from the console's address, so the console's static site sends an `Access-Control-Allow-Origin` header for `/games/*` (set in `render.yaml`).

### 4. Manifest v1

```json
{
  "manifestVersion": 1,
  "id": "aetherhold",
  "name": "Aetherhold",
  "version": "0.1.0",
  "sdk": "^1.0.0",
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

- `components`, `sensors`, `requires` (`headphones`, `vibration`, `motion-sensors`), `permissions` (extra iframe sandbox permissions, such as `allow-pointer-lock`) and `accessibility` take values from fixed lists defined in `@byoc/protocol`. An unknown value makes the manifest invalid, and the game stays out of the catalog.
- The catalog (E4-03) shows `description`, `players`, `durationMinutes`, `requires` and `accessibility`. The host can only start the game when the number of connected players is between `players.min` and `players.max`.
- `sounds` are preloaded by the phones, so that a sound plays on a phone without loading delay.

### 5. Controller layouts

A layout is a JSON object the game sends for one player, several or all. The controller app draws it with the components of `@byoc/ui`.

```json
{
  "id": "preparation",
  "components": [
    { "id": "mana", "type": "label", "text": "Mana: 5" },
    { "id": "floor", "type": "choice", "label": "Floor", "options": ["Floor 1", "Floor 2", "Floor 3"] },
    { "id": "tank", "type": "button", "label": "Place a Tank", "icon": "▲" },
    { "id": "ready", "type": "button", "label": "Ready", "disabled": true }
  ]
}
```

Every interactive component has a unique `id` and a `label`, read by screen readers; the validator refuses a layout without them. `disabled` and `hidden` are optional on every component.

| Type | What the phone sends | What the server checks |
| --- | --- | --- |
| `button` | `{ "pressed": true }` then `{ "pressed": false }` | Boolean |
| `dpad` | `{ "direction": "up" }` (`up`, `down`, `left`, `right` or `null`) | One of these values |
| `joystick` | `{ "x": 0.4, "y": -1 }` | Numbers in [-1, 1] |
| `choice` | `{ "index": 2 }` | Index within `options` |
| `text` | `{ "text": "I have one!" }` | At most `maxLength` characters (200 at most), filtered (E11-04) |
| `touch`, `draw` | `{ "points": [{ "x": 0.1, "y": 0.5 }] }` | Coordinates in [0, 1], at most 64 points per message |
| `motion` | `{ "alpha": 10, "beta": 45, "gamma": -20 }` | Degrees in range; the sensor is declared in `sensors`; the layout also has a touch alternative (E5-04) |
| `label`, `list`, `image`, `timer` | Nothing: display only | — |

Players with no layout yet, for example someone who joins during a game, see a waiting screen drawn by the platform. The game decides whether and when to give them a layout.

### 6. Public API v1

```ts
import { connect } from "@byoc/sdk";

const game = await connect(); // handshake with the console, resolves when the game can start

game.players;                 // [{ id, pseudo, avatar, isHost, connected, options }]
game.on("playerJoin", (player) => {}); // every `on` returns a function that removes the handler
game.on("playerLeave", (player) => {});
game.on("playerReconnect", (player) => {});

game.on("input", ({ playerId, component, value }) => {});

game.setController(target, layout); // target: player id, list of ids, or "all"
game.updateController(target, { mana: { text: "Mana: 4" } }); // change some components without resending the layout
game.feedback(target, { vibrate: [80, 40, 80], sound: { id: "hit", pan: -0.5, volume: 0.6 } });

game.on("start", () => {});
game.on("pause", () => {});
game.on("resume", () => {});
game.setTurn(playerIds);      // display only: "your turn" on the phones and the console
game.setScores({ [playerId]: 120 });
game.unlockAchievement(playerId, "first-blood");
game.end({ ranking: [playerId] });

game.options;                 // room options, set by the host for the TV: { colourBlind, textScale, slowMode, subtitles, readAloud, noFlashing }
// player.options             // each player's own options for their phone: { textScale, readAloud, noVibration }
game.on("optionsChange", ({ playerId, options }) => {}); // playerId is null for the room options
game.announce("The crystal has 3 HP left"); // read aloud and shown as a subtitle when those options are on
```

- `setTurn` only informs the players. The turn itself is enforced through the layouts (§1).
- Scores feed the end screen (E4-04) and, for players with an account, the leaderboards (E11-03). An achievement unlocked by a guest is shown during the session and not saved.

### 7. Platform rules

These apply to every game, without the game doing anything:

- **Start-up:** a game that has not called `connect()` within 10 seconds is unloaded, and everyone returns to the lobby.
- **Health (E7-07):** the console sends a heartbeat every second, and the SDK answers it on its own. A game that misses three heartbeats in a row, or that throws an uncaught error, is unloaded, and everyone returns to the lobby with the room intact (E4-05).
- **Invalid messages:** a message from the game that breaks the contract (unknown type, invalid layout, unknown player) is rejected and logged, and the developer mode shows it as an error. It does not stop the game.
- **Rate of inputs:** the phone sends presses immediately. It groups joystick, touch and sensor values into one message per tick, at most 30 per second, only when a value changed (E6-02). With the default limit of 60 messages per second per player (`RATE_LIMIT_MESSAGES_PER_SECOND`), a player always has room for presses. The SDK splits each group into one `input` event per component.
- **Accessibility (E7-08):** the platform applies what it can by itself: no vibration when `noVibration` is on, text size and contrast on the phones. The game adapts the rest using `game.options` and `player.options`.

### 8. Messages between the console and the game

- Every `postMessage` carries an envelope `{ byoc: 1, type, payload }`.
- The iframe has no `allow-same-origin`, so its origin is `"null"` and cannot identify it. The console accepts a message only if `event.source` is the game's iframe window and the envelope version is supported. It sends to the iframe with the target origin `"*"`, so it never sends anything the game should not see: no session token, no data from another room.
- `@byoc/sdk` follows semantic versioning; the console refuses a game whose `sdk` range it does not support. This v1 API is a target: changes before v1.0 of the platform go through a new ADR or an amendment of this one.

## Consequences

- **Easier:** a game is a web page plus a manifest; the three games, the simulator and the catalog share one contract; the server stays small and never runs third-party code; controller accessibility is guaranteed in one place; game logic can be unit-tested with a fake bridge.
- **Harder:** the SDK, the console bridge and the server relay must stay in sync, so every message type lives in `@byoc/protocol` and is tested on both ends; debugging spans the iframe and the console, so the developer mode log must show `postMessage` traffic too (ADR 0002).
- **Accepted limits:** reloading the console ends the current game; a game cannot draw its own phone interface; achievements of guests are not saved. ECHO's advanced audio (`pitchShift`, `brightness`, `duck`) is not in v1: v1 plays a declared sound with pan and volume on one phone; the rest is an extension to evaluate when ECHO is built.
- **Order of work:**
  1. E7-02: `@byoc/protocol` game messages, `@byoc/sdk` with `connect`, `players`, join, leave and reconnect events, the console game host and a test game.
  2. E7-04: the manifest schema, its validator, the catalog built from `games/`, and the CORS header for `/games/*` in `render.yaml`.
  3. E7-03 and E6: layouts, inputs and the server validation.
  4. E7-05 to E7-08: lifecycle, private feedback, health, accessibility options.
- **Documentation:** this ADR comes with the update of `docs/architecture/tree.md`, `docs/architecture/dependency-rules.md`, `docs/technical/architecture.md`, `docs/game-dev/README.md` and the README project structure, so that no document describes another architecture.
