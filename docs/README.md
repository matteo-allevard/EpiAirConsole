# Documentation

All the documentation of Byoc lives in this folder, in Markdown, and is written as the project moves forward. Pages marked *Planned* are outlines to fill in during the sprint shown.

## For hosts and players

| Page | Content | Status |
| --- | --- | --- |
| [Getting started](user/README.md) | Open the console, create a room, join with a phone | Planned (S3) |
| [Troubleshooting](user/troubleshooting.md) | Connection, latency, phone issues, FAQ | Planned (S6) |

## For game developers

| Page | Content | Status |
| --- | --- | --- |
| [Game developer guide](game-dev/README.md) | SDK reference, controller components, manifest, developer mode, tutorial | Planned (S2 → S5) |

## For contributors

| Page | Content | Status |
| --- | --- | --- |
| [Architecture](technical/architecture.md) | Components, data flow, stack | Planned (S1) |
| [Developer mode](technical/dev-mode.md) | Controller simulator, message log, latency | Done (E7-01) |
| [Deployment](technical/deployment.md) | Render services, URLs, environment variables, troubleshooting | Done (E1-06) |
| [Controller](technical/controller.md) | Joining a room, rendering, sensors, mobile browser support, local HTTPS | In progress (rendering and browser support done) |
| [Text filter](technical/text-filter.md) | What the server hides in nicknames and texts, how, limits, adding a word | Done (E11-04) |
| [CI/CD pipeline](technical/ci-cd.md) | Checks run on every pull request, Git hooks, branch protection | Done (S1) |
| [Architecture Decision Records](adr/README.md) | Why we chose what we chose | Ongoing |

## Project-wide

| Page | Content |
| --- | --- |
| [Accessibility statement](accessibility-statement.md) | Level reached, known limits, planned actions |
| [Brand](brand/README.md) | Logo, colours, typography, sounds, motion and usage rules |
| [Art direction and accessibility](brand/accessibility.md) | Why the art direction meets WCAG 2.2 AA and the RGAA, contrast table, rules for every screen |
| [Credits](CREDITS.md) | External assets and their licences |


## Version

**Current:** `v0.1.0` — Foundation (room creation, player join, first playable flow)

| Version | Target | Content | Status |
| --- | --- | --- | --- |
| `v0.1.0` | End of S1 | Room creation, player join (pseudo + avatar), first controller layout | 🚧 In progress |
| `v0.5.0` | Mid-December 2026 | SDK v1, full platform, two playable games | 📅 Planned |
| `v1.0.0` | End of January 2027 | Three games, accounts, accessibility audit, full documentation | 📅 Planned |

Versioning follows [Semantic Versioning](https://semver.org/). Each tag is created on `main` after the corresponding milestone, and the changes are recorded in [CHANGELOG.md](CHANGELOG.md).