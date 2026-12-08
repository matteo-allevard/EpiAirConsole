# ADR 0006: Our games in TypeScript, no game engine

- **Status:** Accepted
- **Date:** 2026-12-03
- **Deciders:** Clément, Mattéo, Samuel
- **Related:** [ADR 0001](0001-typescript-monorepo-stack.md) (stack), [ADR 0002](0002-game-isolation-iframe.md) (games in sandboxed iframes), [ADR 0005](0005-sdk-architecture.md) (SDK architecture and game contract)

## Context

[ADR 0005](0005-sdk-architecture.md) defines what a game is for the platform: a static web page with a manifest, loaded in a sandboxed iframe on the console. The game holds its own rules, talks to the platform only through `@byoc/sdk`, and describes each phone's controller in JSON; the server relays and validates inputs but never runs game code. Any technology that runs in a browser fits this contract.

This ADR chooses the technology for **our three games**, as [ADR 0001](0001-typescript-monorepo-stack.md) left it open.

What the games need:

| Game | What it needs |
| --- | --- |
| **ECHO** (action, [concept](../game-dev/echo.md)) | Almost no visuals: the TV is a spectator view. 2D movement, wall collisions and sonar "rays" computed by the game about 20 times per second. Sound and vibration on the phones, gyroscope |
| **The Pyramid** (party, [concept](../game-dev/the-pyramid.md)) | Cards, a pyramid, flip animations, timers, private hands, text chat. Read aloud and usable with screen readers |
| **Aetherhold** (turn-based) | Asymmetric tower defense, 1 vs 1: a board, turns, choices on the phones |

Other constraints:

- **Accessibility:** WCAG 2.2 AA, and one game fully playable without sight.
- **Tests:** the subject requires unit tests of each game's logic.
- **Load time:** each game is downloaded into an iframe at launch, on the host's screen.
- **Team:** three people, three days a week, already working in TypeScript and React. About eight weeks left.

## Options considered

### Option A: TypeScript and web standards (DOM + React, Canvas when needed, WebAudio), no game engine

- Pros: same language and tools as the platform and the SDK (Vite, Vitest, ESLint, CI); the SDK is typed for TypeScript first, so games get typed events and layouts; DOM rendering is accessible by default (screen readers, keyboard, text size); small bundles, fast to load in an iframe; nothing new to learn.
- Cons: no built-in physics, scene graph or sprite tools; anything game-engine-like (collisions, game loop) is written by hand.

### Option B: TypeScript with Phaser

- Pros: mature 2D engine with physics, sprites, tweens and input; good for arcade games.
- Cons: none of our games needs sprites or physics; Phaser draws on a canvas, which screen readers cannot read, so accessibility (The Pyramid, game playable without sight) would have to be rebuilt beside it; large bundle; a new framework to learn for the whole team.

### Option C: TypeScript with PixiJS

- Pros: fast 2D canvas rendering, lighter than Phaser, rendering only.
- Cons: same accessibility problem as any canvas; adds nothing our games need today.

### Option D: a game engine exported to the web (Godot, Unity)

- Pros: full editors and tooling for games.
- Cons: games written in another language (GDScript, C#), with glue code to reach our TypeScript SDK; heavy WebAssembly exports, slow to load in an iframe; poor screen reader support; nobody in the team knows them.

### Option E: Rust or another language compiled to WebAssembly

- Pros: performance.
- Cons: no performance problem to solve; glue code to reach the SDK; a new language for the team.

## Decision

We use **Option A** for our three games:

| Part of a game | Choice |
| --- | --- |
| Game rules | Pure TypeScript module per game: state, actions, validation, no browser or network code |
| Game screen (in the iframe) | TypeScript + React (DOM) by default; Canvas 2D for a view that really needs it (such as ECHO's spectator map) |
| Link to the platform | `@byoc/sdk` only ([ADR 0005](0005-sdk-architecture.md)) |
| Sound | Sounds declared in the manifest and played on the phones through the SDK; WebAudio on the TV if a game needs sound there |
| Tests | Vitest, like the rest of the repository |

**No game engine is added.** A game that later needs one (for example PixiJS for heavy 2D animation) may add it inside its own folder, with a short ADR. The SDK stays engine-agnostic, so this changes nothing for the platform or the other games. External developers remain free to use any library, as ADR 0005 allows.

## Consequences

- **Effort:** this is the cheapest option for the team. Nobody learns a new language or framework, one set of tools and CI checks covers everything, and the accessibility work done for the console (semantic HTML, focus, screen readers) applies directly to the games.
- **Each game keeps its rules apart from its screen** inside its folder (`games/<id>/`): the rules module is pure TypeScript and is unit-tested with a fake SDK bridge (ADR 0005), which covers the game logic tests required by the subject.
- **ECHO** computes movement, collisions and sonar in its rules module (simple geometry, written by hand), and plays its cues on the phones with `game.feedback` (sound with pan and volume, vibration). Spatial audio beyond pan and volume (HRTF, pitch, brightness, ducking) is not in SDK v1: it is an extension to evaluate when ECHO is built (ADR 0005, accepted limits).
- **The Pyramid and Aetherhold** are mostly DOM: cards and boards are HTML elements, animated with CSS, readable by screen readers.
- **If a game turns out to need heavy real-time graphics**, we revisit this choice for that game only.
