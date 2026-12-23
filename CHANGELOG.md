# Changelog

All notable changes to this project are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project uses [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

<!--
  How to update this file:
  - Add your change under "Unreleased" in the same pull request as the change itself.
  - Use one of these sections: Added, Changed, Deprecated, Removed, Fixed, Security.
  - Write for a user or a contributor, not for yourself: what changed, not how.
  - When tagging a release, rename "Unreleased" to the version and date, then add a new empty "Unreleased".
-->

## [Unreleased]

### Added

- Private messages and targeted feedback (E7-06): the server checks every `game.feedback` again (at most 10 vibration steps and 5 s in all, known fields only) and sends it, like layouts, to the targeted phones only, tested for a secret role; every vibration also shows a yellow frame around the phone's screen, the only cue on iPhone; the preview page logs each feedback and "Fire" vibrates in the `sdk-test` game; `game.feedback` is documented in the SDK reference
- Changing the controller during the game (E6-05): documented and tested from the game to the phone, with what happens to inputs and held controls; the `sdk-test` game switches one player between two controllers
- Touch zone and drawing on the phone (E6-04): `touch` sends the position of each finger (and `{ points: [] }` when they are lifted, now accepted by the server) and works with the arrow keys; `draw` shows the line on the phone and sends each stroke while it is drawn, at most 30 messages per second, without losing a point, in messages that join up. Both are 4:3 and in the controller demo page
- Text field and choice on the phone (E6-03): `text` sends a message with Enter or Send, shows the characters left and keeps the keyboard open; `choice` shows 2 to 12 large answer buttons for votes, marks the picked one with a check and lets the player change their vote. A layout with a new `id` clears typed text and picked answers. Both are in the controller demo page
- Text filter (E11-04): the server refuses an offensive nickname, even glued to other words or digits (`GrosConnard69`), and hides offensive words in text inputs with `*` before the game gets them; it sees through case, accents, repeated letters, lookalike characters and separators (`c0nn4rd`, `f.u.c.k`). French and English list, documented in `docs/technical/text-filter.md`
- Controller components in `@byoc/ui`: button, d-pad and joystick, usable with touch, keyboard and screen readers; the joystick sends at most 30 messages per second, only when it moves (E6-01, E6-02)
- Controller layout types and validators in `@byoc/protocol`; the server rejects a game with an invalid layout and any input that does not match the current layout
- The controller behaves like an app: screen kept on, full screen at the first tap, orientation lock or "turn your phone" screen, no accidental zoom, scroll or text selection, web app manifest (E5-02)
- Developer mode on the console (local, or `?dev` online): simulated controllers in the browser, message log, latency from press to console and to the server against the 100 ms target (E7-01)
- Controller demo page (`/demo.html`, development only) to try every component on a real phone
- Online URLs of the console, the controller and the server in the README and the deployment documentation
- Continuous deployment on Render: `render.yaml` Blueprint for the server, console and controller, deployed after the CI passes on `main`
- Production build of the server (esbuild bundle) and `npm start`
- ADR 0004: hosting on Render (real-time server as a web service, console and controller as static sites)
- ADR 0006: our games in TypeScript, DOM rendering by default, no game engine
- ADR 0005: SDK architecture and game contract. Games run in a sandboxed iframe on the console and use `@byoc/sdk`, phones show controllers described in JSON, and the server relays and validates without running any game
- Screen SDK (E7-02): `@byoc/sdk` with `connect()`, the player list (nickname, avatar, host, connection) and the `playerJoin`, `playerLeave` and `playerReconnect` events; the console runs a game in a sandboxed iframe and keeps it informed of the players; game messages and their validators in `@byoc/protocol`
- `games/sdk-test`, a test game that shows the players and the SDK events, and a development-only preview page (`/dev/game-host`) to run a game with simulated players
- SDK reference for game developers (`docs/game-dev/sdk-reference.md`)
- Game manifest (E7-04): schema and validator in `@byoc/protocol`, with fixed lists of components, sensors, requirements, iframe permissions and accessibility features; the console builds its game catalog from `games/*/manifest.json`, leaves out an invalid game and says why, and builds each game into `dist/games/<id>/`. Adding a game is adding its folder
- Game manifest reference for game developers (`docs/game-dev/manifest-reference.md`)
- Player inputs (E7-03): `game.setController()` gives a layout to every player, one or several, and `game.on("input")` receives each player's actions (buttons, D-pad, joystick, choices, text, touch, drawing, motion); the layout schema and the input checks in `@byoc/protocol`; the server keeps each player's layout, sends it to their phone only and refuses any input that does not match it; the preview page simulates each player's controller
- Game lifecycle (E7-05): `game.on("start" | "pause" | "resume")`, `game.state`, `game.setTurn()`, `game.setScores()`, `game.unlockAchievement()` and `game.end()` in `@byoc/sdk`; the host pauses and resumes the game from the console, the phones show "Game paused" or "Your turn" (with a short vibration), and achievements appear as a notice on the console
- Results screen (E4-04): ranking, scores and achievements at the end of a game, with "Play again", "Change game" and "Back to the lobby", without the players reconnecting; each phone shows its own rank and score
- Game health checks (E7-07): the console unloads a game that does not call `connect()` within 10 seconds, misses 3 heartbeats in a row or throws an uncaught error; the SDK answers the heartbeats and reports uncaught errors on its own
- Back to the lobby after a crash (E4-05): the players stay in the room, the host sees which game stopped and why (with details for the developer), and the phones say the game stopped working
- Game catalog (E4-03): each card shows the players, duration, needs and accessibility features read from the manifest, with a "Play" button that starts the game in one click; a game can only start when the number of players in the room fits its manifest, and the console says why when it cannot
- `games/sdk-test` buttons to score, pass the turn, unlock an achievement, end the game, throw an error and freeze, and pause, resume and reload buttons on the preview page (`/dev/game-host`)
- ESLint (with accessibility rules), Prettier, and Git hooks that lint staged files and check commit messages (Conventional Commits)
- GitHub Actions CI on every pull request: lint, format, typecheck, tests with coverage thresholds, build, dependency audit, Docker image build and PR title check
- HTTP test for room creation (`POST /api/rooms`)
- One-command start: `npm run dev` (or `docker compose up`) runs the server, the console and the controller together
- Pre-start check that stops with an explicit message when Node.js is too old, dependencies are missing or a port is taken, and creates `.env` from `.env.example` on first run
- `npm run dev:host` to reach the console and the controller from a phone on the local network
- Placeholder controller page that shows the room code from the QR code link
- README, CONTRIBUTING, LICENSE (MIT) and CODE_OF_CONDUCT
- Issue templates (user story, bug report) and pull request template
- `.env.example`, `.gitignore` and `.nvmrc`
- Documentation structure in `docs/`, with the first Architecture Decision Records:
  - ADR 0001: TypeScript monorepo stack
  - ADR 0002: games isolated in sandboxed iframes
  - ADR 0003: English for code and documentation
- ECHO action game concept (E8-01): asymmetric horror, pure-sound gameplay, both roles fully playable without sight (`docs/game-dev/echo.md`)
- Room creation flow (E3-01): the host opens the console, clicks "Create a room", and gets a short non-guessable code plus a QR code. The server supports multiple rooms in parallel with unique 4-character codes.
- Player join flow (E3-02): pseudo + avatar picker, Socket.IO join handshake, 8-player cap, first joiner becomes host, silent promotion on leave
- Console full-screen toggle (E4-01)
- Controller displays game layout via a temporary demo trigger (E5-01) — real game start lands in E4-02
- Local phone join guide with firewall, port conflicts and troubleshooting (E14-01, `docs/technical/local-phone.md`)
- `VERSION` file and `## Version` section in README (E1-08)
- Product identity (E2): Byoc logo, Night violet palette with WCAG contrast ratios, two-page style guide and full identity guide in `docs/brand/`
- Sound identity (E2-03): interface sounds, one note per player, startup jingle and room ambience, synthesized in the browser and can be turned off
- `@byoc/ui` package with brand tokens, motion tokens, spinner, progress bar, skeleton, beacon loader and sounds
- Art direction accessibility page (`docs/brand/accessibility.md`): why version 1.1 of the art direction meets WCAG 2.2 AA and the RGAA, criterion by criterion, with the contrast table and the rules every screen follows; a test checks every allowed colour pair of `tokens.css`
- HTML sources of the two PDF guides in `docs/brand/guides/`, with the PowerShell command to export them again with Chrome
- Brand tokens `--byoc-line` (outline of fields and controls), `--byoc-focus` (Sun, or Violet inside `.byoc-light`) and `--byoc-dark-success`, `--byoc-dark-error`, `--byoc-dark-info` for light backgrounds

### Changed

- The console shows the Byoc logo and uses the shared brand tokens (E2-01)
- Folder tree, dependency rules, architecture overview, game developer guide and README project structure follow ADR 0005: no controller-side SDK, no `packages/controller-ui`, the server never loads a game, `@byoc/` package names
- `games/*` are npm workspaces; `@byoc/protocol` has a single entry point (`index.ts`) and its own tests
- README features: one SDK, used by the game on the console, instead of a screen-side and a controller-side SDK (ADR 0005)
- The console runs a game from its manifest: the iframe loads the `entry` page and only gets the sandbox permissions the manifest lists; the preview page (`/dev/game-host`) lists the games of the catalog and the folders left out
- Render serves `/games/*` with `Access-Control-Allow-Origin: *` and redeploys the console when `games/`, `packages/sdk/` or `packages/ui/` change
- Phones get their own layout through `controller:layout` (or `null` for the waiting screen) instead of the game's single layout in `game:started`; the demo game's layout also goes through the server's layout store, so its inputs are checked like a real game's
- Art direction 1.1: Night 3 is kept for hover backgrounds and separators, the secondary button has a Lilac outline, links are always underlined, the logo intro can be skipped, and the Sounds switch is on the waiting screen; contrast ratios in the brand documentation are rounded down; the style guide and the identity guide PDFs show version 1.1
- `game:stop` takes a reason (`stopped` or `crashed`), and a room's running game keeps its pause state and whose turn it is, so a player who joins during a game gets them too
- The console's room logic moved to a `useConsoleRoom` hook; the lobby only shows the room and the selected game
- Layouts may use every component of ADR 0005 §5 (`choice`, `text`, `touch`, `draw`, `motion`, `list`, `image`, `timer` too); the phone draws `label`, `button`, `dpad` and `joystick` for now

### Fixed

- A phone switched from a landscape controller to one with no orientation turns freely again, instead of staying locked in landscape; the lock is also released when the game ends (E6-05)
- A phone on the local network can now join a room in development: the console and controller dev servers forward `/api` and `/socket.io` to the real-time server, instead of the phone trying to reach its own `localhost`. Joining shows an error after 8 seconds instead of waiting forever when the server cannot be reached
- A phone stays in the room when a game stops: it shows the waiting screen instead of the join form (which made it join a second time)
- Simulated controllers are numbered 1, 2, 3… and reuse the number of a removed one, instead of jumping by two
- Players already in the room now receive the game's controller when the game starts, not only players who join afterwards
- The art direction failed WCAG 2.2 AA on seven points (outlines in Night 3, Sun focus on light backgrounds, links marked by colour only, intro and ambience without a way to stop them, no state colours for light backgrounds, Error text on Night 3): the controller's pseudo field now has a visible outline, links are underlined in the console and the controller, and the sensory kit's switch and secondary buttons are visible
- The developer mode panel (`?dev`) and the preview page (`/dev/game-host`) are back on the console after the game catalog rework

[Unreleased]: https://github.com/matteo-allevard/EpiAirConsole/commits/main