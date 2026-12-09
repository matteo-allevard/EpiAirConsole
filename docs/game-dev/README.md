# Game developer guide

> **Planned (Sprints 2 to 5).** This guide lets any developer build a game for Byoc without touching the platform code.

The SDK is **not a game engine**. Use any library you like to draw, animate and play sounds. The SDK is the link between your game and the console: it gives your game access to the players, their phones and the platform services.

A game is a static web page with a `manifest.json`, run in a sandboxed iframe on the console. It imports `@byoc/sdk` and describes each player's phone controller in JSON; the platform draws it. The contract is decided in [ADR 0005](../adr/0005-sdk-architecture.md).

## Planned contents

| Page | Content |
| --- | --- |
| Quick start | Create, run and test an empty game in the developer mode |
| [SDK reference](sdk-reference.md) | Players, inputs, controller layouts, private feedback (sound, vibration), game lifecycle, turns, scores, achievements. *Today: connection, players, controller layouts and player inputs* |
| [Controller layouts](sdk-reference.md#controller-layouts) | Describing a controller in JSON, changing it during the game, what each component sends |
| Controller components | Buttons, D-pad, joystick, touch area, text input, multiple choice, drawing, sensors |
| Accessibility options | Colour-blind modes, text size, slow mode, subtitles, text-to-speech, no flashing, no vibration |
| [Game manifest](manifest-reference.md) | Name, version, players, duration, components, sensors, requirements, sounds, accessibility features; how the catalog is built |
| Tutorial | From zero to a small multiplayer game |
