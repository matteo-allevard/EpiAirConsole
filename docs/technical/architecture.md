# Architecture

> **Planned (Sprint 1).** To be completed with a component diagram and data flows once the first room works end to end.

## Components

| Component | Folder | Role |
| --- | --- | --- |
| Console | `apps/console` | Main screen: rooms, waiting room, catalog, end screen; hosts the running game in an iframe |
| Controller | `apps/controller` | Phone web app: joins a room, renders the controller described by the game, reads sensors |
| Real-time server | `apps/server` | Rooms, players, reconnection, host handover, validation of every action; relays game messages, never runs a game |
| SDK | `packages/sdk` | Public API used by a game inside its iframe: players, inputs, controller layouts, feedback, lifecycle, accessibility options |
| UI | `packages/ui` | Brand tokens, sounds, loaders, and the controller components that draw a layout (buttons, joystick, drawing…) |
| Protocol | `packages/protocol` | Shared message types, controller layout schema, manifest schema |
| Games | `games/*` | Static web pages with their manifest, loaded in a sandboxed iframe on the console |

## Data flow

*To be written: room creation, join.*

**During a game** ([ADR 0005](../adr/0005-sdk-architecture.md)):

- **Catalog:** the console reads every `games/*/manifest.json` when it starts or builds, and keeps the valid ones in its catalog ([manifest reference](../game-dev/manifest-reference.md)). Adding a game is adding its folder.
- **Start:** the console loads the game's `entry` page, `/games/<id>/index.html`, in a sandboxed iframe (`apps/console/src/game-host/`). The game calls `connect()`, which sends `hello`; the console answers `welcome` with the players, then sends the new player list each time it changes. The SDK turns each list into `playerJoin`, `playerLeave` and `playerReconnect` events ([SDK reference](../game-dev/sdk-reference.md)).
- **Input, phone to game:** phone → server (checks the component against the player's current layout and the value; the rate limit comes with E3-09) → console → game iframe (`postMessage`).
- **Controller, game to phone:** game → console → server → only the targeted phones. The server keeps each player's current layout; sending it back to a phone that reconnects comes with E3-04. Private messages and vibration follow the same path, to one player only.

## Stack

See [ADR 0001](../adr/0001-typescript-monorepo-stack.md), [ADR 0002](../adr/0002-game-isolation-iframe.md) and [ADR 0005](../adr/0005-sdk-architecture.md).

## Still to document

- Data model: room, player, account, game, match, score, achievement
- Real-time protocol: messages, synchronisation, latency, reconnection, host handover
- Deployment and CI/CD pipeline
- Load test results
