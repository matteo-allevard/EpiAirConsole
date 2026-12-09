# BYOC — Dependency rules

> Enforced by code review today, by a CI script in a future story (see
> E1-05). Any violation is a bug. The split between games, SDK, console,
> server and controller comes from [ADR 0005](../adr/0005-sdk-architecture.md).

## Hierarchy

```
games/*            → packages/sdk/ → packages/protocol/
apps/console/      → packages/ui/  → packages/protocol/
apps/controller/   → packages/ui/  → packages/protocol/
apps/server/       → packages/protocol/
```

`packages/protocol/` is the base that everything shares. Games only see
the SDK; the apps never import the SDK.

## Rules per package

### `packages/protocol/`
- **May import:** nothing from the project. Only TypeScript itself and
  TypeScript-builtin types.
- **Must not import:** `packages/sdk/`, `packages/ui/`, `apps/*`, `games/*`.
- **Allowed content:** types, constants, pure validators, pure helpers
  for message encoding. This includes the game messages, the controller
  layout schema and the manifest schema.

### `packages/ui/`
- **May import:** `packages/protocol/`.
- **Must not import:** `packages/sdk/`, `apps/*`, `games/*`.
- **Allowed content:** React components, hooks, styles, brand tokens and
  browser-only helpers (sounds, loaders). The controller components that
  draw a layout live in `src/controller/`. No business logic. No network calls.

### `packages/sdk/`
- **May import:** `packages/protocol/`.
- **Must not import:** `packages/ui/`, `apps/*`, `games/*`.
- **Allowed content:** the public game API used by a game inside its
  iframe: players, inputs, controller layouts, feedback, lifecycle,
  accessibility options, and the `Bridge` it talks through. No React, no
  network calls.

### `apps/console/`
- **May import:** `packages/protocol/`, `packages/ui/`.
- **Must not import:** `packages/sdk/`, `apps/controller/`, `apps/server/`, `games/*`.
- **How it runs a game:** it loads `games/<id>/index.html` in a sandboxed
  iframe and talks to it through `postMessage`, with the message types of
  `packages/protocol/` (`src/game-host/`). Its Vite plugin
  (`vite-plugins/games.ts`) reads every `games/*/manifest.json` to build
  the catalog, serves the `games/` folder in development and builds each
  game into `dist/games/<id>/` for production. It never imports a file
  from a game.

### `apps/controller/`
- **May import:** `packages/protocol/`, `packages/ui/`.
- **Must not import:** `packages/sdk/`, `apps/console/`, `apps/server/`, `games/*`.

### `apps/server/`
- **May import:** `packages/protocol/`.
- **Must not import:** `packages/ui/`, `packages/sdk/`, `apps/console/`,
  `apps/controller/`, `games/*`.
- **Games:** the server never loads nor runs a game. It relays game
  messages between the console and the phones, and validates each input
  against the layout the game last sent to that player.

### `games/*`
- **May import:** `packages/sdk/` (bundled into the game's build), and
  the types of `packages/protocol/` that the SDK re-exports.
- **Must not import:** `apps/*`, other `games/*`, or any platform
  internal. A game talks to the platform only through the SDK. Each game
  is isolated from every other game.
- **Package:** a game written in TypeScript is an npm workspace named
  `@byoc/game-<id>`, whose only project dependency is `@byoc/sdk`.

## Naming conventions

| Kind | Pattern | Example |
| --- | --- | --- |
| App | `@byoc/<app>` | `@byoc/console` |
| Shared package | `@byoc/<name>` | `@byoc/protocol` |
| Game | `@byoc/game-<name>` | `@byoc/game-echo` |

## Rule of thumb

If you hesitate between `apps/` and `packages/`:

- **Used by one app only** → `apps/<app>/`
- **Used by two apps or more** → `packages/<name>/`

An `apps/` folder must never contain code that would be useful to
another `apps/` folder.

## Common mistakes and their fix

| Mistake | Fix |
| --- | --- |
| `apps/console` imports `apps/controller/utils/foo` | Move `foo` to `packages/ui/` and import from there |
| `apps/server` imports a game's source file | Forbidden. The server only relays and validates game messages; the game runs in the console iframe |
| `packages/sdk` imports a React component from `packages/ui` | The SDK is framework-agnostic; if you need UI, put the component in `packages/ui` and have the app import both |
| `apps/console` imports `@byoc/sdk` to talk to the game | Use the message types of `@byoc/protocol`: the SDK is the game's side of the bridge, not the console's |
| A game imports `@byoc/server` or `@byoc/console` | Forbidden. Games talk to the platform only through `@byoc/sdk` |

## Enforcement (planned)

A CI script will parse every `import` and fail if a forbidden dependency
is found. Until then, reviewers are responsible.

The script will:
1. Walk every `package.json` in `apps/` and `packages/`.
2. Walk every TypeScript file in each package.
3. Compare imports against the rules above.
4. Print a table of violations and exit non-zero.
