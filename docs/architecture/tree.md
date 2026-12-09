# BYOC — Folder tree

> This is the actual structure of the repository. Any change must be
> reflected here **and** in `docs/architecture/dependency-rules.md`, in the
> same pull request. Folders marked *(planned)* do not exist yet.



```
BYOC/
├── apps/ # Deployable applications
│ ├── console/ # Main screen (TV / browser)
│ │ ├── src/
│ │ │ ├── game-host/ # Game catalog, runs a game in its iframe and talks to it (postMessage)
│ │ │ └── dev/ # Development-only pages, left out of the production build
│ │ ├── public/
│ │ ├── package.json
│ │ ├── tsconfig.json
│ │ ├── vite-plugins/
│ │ │ └── games.ts # Reads games/*/manifest.json, serves the games in development, builds them
│ │ ├── vite.config.ts
│ │ └── vitest.config.ts
│ ├── controller/ # Smartphone controller
│ │ ├── src/
│ │ ├── public/
│ │ ├── package.json
│ │ ├── tsconfig.json
│ │ └── vite.config.ts
│ └── server/ # Real-time server
│ ├── src/
│ │ ├── http/
│ │ ├── rooms/
│ │ ├── games/ # Game relay: each player's current layout (input checks in protocol)
│ │ └── index.ts
│ ├── package.json
│ └── tsconfig.json
├── packages/ # Shared code (never deployed alone)
│ ├── protocol/ # Message types, constants and their validators
│ │ ├── index.ts # Entry point: re-exports every file
│ │ ├── rooms.ts # Rooms and players
│ │ ├── game.ts # Messages between the console and a game
│ │ ├── controller.ts # Controller layouts, player inputs and their checks
│ │ ├── manifest.ts # Game manifest schema and validator
│ │ ├── package.json
│ │ └── tsconfig.json
│ ├── sdk/ # Public game SDK, used by games in their iframe
│ │ ├── src/
│ │ │ └── index.ts # Public API: the only entry point
│ │ ├── package.json
│ │ └── tsconfig.json
│ └── ui/ # Shared UI: brand tokens, sounds, loaders, React components
│ ├── src/
│ │ ├── brand/
│ │ └── controller/ # (planned) Components that draw a controller layout
│ ├── package.json
│ └── tsconfig.json
├── games/ # One folder per game, each one a static web page (npm workspaces)
│ ├── sdk-test/ # Test game: shows the players and the SDK events
│ │ ├── manifest.json
│ │ ├── index.html
│ │ ├── main.ts
│ │ ├── package.json
│ │ └── tsconfig.json
│ ├── echo/ # (planned)
│ ├── the-pyramid/ # (planned)
│ └── aetherhold/ # (planned)
├── docs/
│ ├── adr/ # Architecture Decision Records
│ ├── architecture/ # Folder tree (this file) and dependency rules
│ ├── brand/ # Logo, style guide, identity guide, sounds and motion
│ ├── game-dev/ # Game developers: SDK, manifest, game concepts
│ ├── technical/ # Architecture, controller, CI/CD, deployment, developer mode
│ └── user/ # Hosts and players
├── scripts/ # Dev and maintenance scripts
├── .github/ # CI/CD, templates
├── package.json # Workspace root (npm workspaces)
├── tsconfig.base.json
├── README.md
├── CONTRIBUTING.md
├── CODE_OF_CONDUCT.md
├── CHANGELOG.md
├── LICENSE
└── .env.example

```


## Where to find what

| Need | Location |
| --- | --- |
| Add a new game | `games/<id>/` with `manifest.json` + `index.html` (see `docs/game-dev/manifest-reference.md`) |
| Change the protocol | `packages/protocol/` |
| Add a shared component | `packages/ui/src/` |
| Touch the game-developer API | `packages/sdk/src/` (and `docs/game-dev/sdk-reference.md`) |
| Change how the console runs a game | `apps/console/src/game-host/` |
| Change the server behaviour | `apps/server/src/` |
| Change the main screen | `apps/console/src/` |
| Change the phone controller | `apps/controller/src/` |
| Write a decision | `docs/adr/NNNN-<title>.md` |
| Update the dependency rules | `docs/architecture/dependency-rules.md` |

## Rules

1. **Any change to the tree** requires a matching update in this file
   and in `docs/architecture/dependency-rules.md`, in the same pull request.
2. **A new package** must appear in `CONTRIBUTING.md` (its naming and
   purpose), in this tree, and in the dependency rules.
3. **A game is a static web page** (ADR 0005). It runs in a sandboxed
   iframe on the console and talks to the platform only through
   `@byoc/sdk`. It may be written in any language that compiles to
   JavaScript or WebAssembly, with any drawing library.