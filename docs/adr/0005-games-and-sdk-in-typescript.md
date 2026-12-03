# ADR 0005: Games and SDK in TypeScript, no game engine

- **Status:** Accepted
- **Date:** 2026-11-25
- **Deciders:** Clément, Mattéo, Samuel

## Context

We must ship a game SDK (screen side and controller side) and three original games built only with that SDK. [ADR 0001](0001-typescript-monorepo-stack.md) chose TypeScript for the platform but left the game technology open.

What we know about the games:

| Game | What it needs |
| --- | --- |
| **ECHO** (action, [concept](../game-dev/echo.md)) | Almost no visuals: the TV is a spectator view. 2D movement, wall collisions and sonar "rays" simulated by the server at 20 Hz. Spatial sound (WebAudio `PannerNode` with HRTF), haptics and gyroscope on the phones |
| **The Pyramid** (party, [concept](../game-dev/the-pyramid.md)) | Cards, a pyramid, flip animations, timers, private hands, text chat. Read aloud and usable with screen readers |
| **Game 3** (turn-based) | Not designed yet; the subject suggests cards, board or strategy, so most likely the same needs as The Pyramid |

Other constraints:

- **Server authority** (subject): the server validates every player action, so each game's rules must run on the server (Node.js).
- **Accessibility:** WCAG 2.2 AA, and one game fully playable without sight.
- **Isolation** ([ADR 0002](0002-game-isolation-iframe.md)): each game runs in a sandboxed iframe and only talks to the platform through the SDK.
- **External developers** must be able to write a game with the SDK and their usual web tools.
- **Team:** three people, three days a week, already working in TypeScript and React. About two months left.

## Options considered

### Option A: TypeScript, web standards (DOM + React, Canvas when needed, WebAudio), no game engine

- Pros: one language for the platform, the SDK, the games and their server-side rules; the same rules module runs on the server (authority) and can be reused for previews or tests; DOM rendering is accessible by default (screen readers, keyboard, text size); WebAudio gives full control over spatial sound, which ECHO needs anyway; same tooling as the rest of the repo (Vite, Vitest, ESLint, CI); small bundles, fast load in an iframe; no new framework to learn.
- Cons: no built-in physics, scene graph or sprite tools; anything game-engine-like (collisions, game loop) is written by hand.

### Option B: TypeScript with Phaser

- Pros: mature 2D engine with physics, sprites, tweens and input; good for arcade games.
- Cons: none of our games needs sprites or physics; Phaser renders to a canvas, which screen readers cannot read, so accessibility (The Pyramid, game playable without sight) would have to be rebuilt beside it; its audio layer does not expose HRTF spatial panning, so ECHO would bypass it; large bundle; a new framework to learn for the whole team.

### Option C: TypeScript with PixiJS

- Pros: fast 2D canvas rendering, lighter than Phaser, rendering only.
- Cons: same accessibility problem as any canvas; adds nothing our games need today.

### Option D: a native game engine exported to the web (Godot, Unity)

- Pros: full editors and tooling for games.
- Cons: the games would be written in another language (GDScript, C#), so their rules could not run on our Node.js server: server authority would mean writing every rule twice; heavy WebAssembly exports, slow to load on phones and in an iframe; poor screen reader support; nobody in the team knows them; hard to wire to our SDK.

### Option E: Rust or another language compiled to WebAssembly

- Pros: performance.
- Cons: no performance problem to solve; same "rules in two languages" problem as option D; new language for the team.

## Decision

We use **Option A**:

| Layer | Choice |
| --- | --- |
| SDK (`packages/sdk`) | TypeScript, published as ES modules with type definitions, so it can also be used from plain JavaScript |
| Game rules (server side) | Pure TypeScript module per game: state, actions, validation, no browser or network code |
| Game screen (console, in the iframe) | TypeScript + React (DOM) by default; Canvas 2D for a view that really needs it (such as ECHO's spectator map) |
| Game sound | WebAudio, including `PannerNode` (HRTF) for spatial sound |
| Tests | Vitest, like the rest of the repo |

**No game engine is added.** A game that later needs one (for example PixiJS for heavy 2D animation) may add it inside its own folder, with a short ADR; the SDK stays engine-agnostic, so this changes nothing for the platform or the other games.

## Consequences

- **Estimated effort, for this team:** this is the cheapest option. Nobody learns a new language or framework; one set of tools and CI checks covers everything; the accessibility work done for the console (semantic HTML, focus, screen readers) applies directly to the games.
- **Each game is split in two parts:** `rules` (pure TypeScript, run by the server, unit-tested) and `screen` (rendered in the iframe through the SDK). This makes server-side validation and the logic tests required by the subject straightforward.
- **The SDK API is designed for TypeScript first:** typed events, typed controller layouts, typed manifest. The game developer guide shows examples in TypeScript, and notes they also work in JavaScript.
- **ECHO** keeps its movement, collisions and sonar in the server-side rules (simple geometry, written by hand) and plays its sound through the platform's audio primitives on the phones.
- **The Pyramid and game 3** are mostly DOM: cards and boards are HTML elements, animated with CSS, readable by screen readers.
- **If a game turns out to need heavy real-time graphics**, we revisit this choice for that game only.
- `docs/architecture/tree.md` must show the `rules` / `screen` split for each game when the first game is implemented.
