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

### Changed

- The console shows the Byoc logo and uses the shared brand tokens (E2-01)
- Folder tree, dependency rules, architecture overview, game developer guide and README project structure follow ADR 0005: no controller-side SDK, no `packages/controller-ui`, the server never loads a game, `@byoc/` package names
- `games/*` are npm workspaces; `@byoc/protocol` has a single entry point (`index.ts`) and its own tests
- README features: one SDK, used by the game on the console, instead of a screen-side and a controller-side SDK (ADR 0005)
- The console runs a game from its manifest: the iframe loads the `entry` page and only gets the sandbox permissions the manifest lists; the preview page (`/dev/game-host`) lists the games of the catalog and the folders left out
- Render serves `/games/*` with `Access-Control-Allow-Origin: *` and redeploys the console when `games/`, `packages/sdk/` or `packages/ui/` change
- Phones get their layout through `controller:layout` (or `null` for the waiting screen) instead of `game:started`, and send `player:input { component, value }` instead of `{ componentId, value }`; the demo game's layout also goes through the server's layout store, so its inputs are checked like a real game's

[Unreleased]: https://github.com/matteo-allevard/EpiAirConsole/commits/main