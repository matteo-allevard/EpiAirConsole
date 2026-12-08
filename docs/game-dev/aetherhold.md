# Aetherhold — turn-based game concept (E10-01)

- **Status:** Draft, to be validated by the Product Owner
- **Backlog:** E10-01 (concept) · next: E10-02 (first playable version)
- **Genre:** turn-based asymmetric tower defense — 1 vs 1
- **Players:** 2 (1 Attacker, 1 Defender), same room in front of the same screen · **Duration:** 5 phases, about 10 to 15 minutes

## Pitch

A tower protects a mana crystal at its summit. At the top of the stairs, a Defender waits, with traps and creatures. At the base, an Attacker assembles an army. Every phase, both sides place their units in secret. Then the combat resolves, floor by floor, and the tower tells everyone who survived.

The Defender has five phases to keep the crystal alive. The Attacker has five phases to break through.

**Only one of them leaves the tower standing.**

## Why this game

E10 asks for a game that proves three capabilities of the platform, not just any game:

| E10 requirement | How Aetherhold covers it |
| --- | --- |
| Controller switching during a game (E6-05) | Three manettes per phase: Preparation (place units), Combat (cast a spell), Result (read the log). |
| Turn management (E7-05) | Five phases, each with a timed Preparation, an auto-resolved Combat, and a Result screen with a score. |
| Reconnection (E3-04) | Combat is auto-resolved: a disconnected player returns after combat with no penalty, because the phase does not depend on them. |
| Server validation (E3-08) | The game, on the console, holds both hands, resolves combat and reveals the log ([ADR 0005](../adr/0005-sdk-architecture.md)); the server only accepts inputs that are in each player's current controller. |
| Private messages (E7-06) | Each player's units are hidden until the reveal. |
| SDK accessibility options (E7-08) | Slow mode, colour-blind modes, reduced motion, screen reader log. |

Aetherhold is the only one of the three games (with the party game) that uses **all of these capabilities through the gameplay**, not as a demo.

## Setting and setup

**The tower.** Three floors plus the crystal chamber at the summit:

- **Floor 1** — the Attacker's entry point.
- **Floor 2** — a chokepoint, where the Defender often sets a trap.
- **Floor 3** — the last line of defence.
- **Summit** — the mana crystal, **10 HP**. Only Attacker units that reach it can damage it.

**Units.** Both players draw from the same three unit types:

| Unit | HP | Damage | Cost | Note |
| --- | --- | --- | --- | --- |
| Tank | 4 | 1 | 2 | Slow, resilient |
| Runner | 2 | 2 | 1 | Fast, fragile |
| Ranged | 2 | 2 | 2 | Attacks first in the resolution order |

**Mana.** Each player starts with **5 mana** and gains **5 mana per phase**. Unspent mana does not carry over.

**Hidden hands.** Neither player sees the opponent's placement during Preparation.

## How a game goes

A game is **five phases**. Each phase has the same structure.

| Step | Where | Duration | What happens |
| --- | --- | --- | --- |
| **Preparation** | Both phones | 90 s (180 s in slow mode) | Both players spend mana and place units, floor by floor. The Defender also places one trap. The opponent sees nothing. |
| **Reveal** | Console | 5 s | Every placed unit is revealed on the tower. Nothing can change after this point. |
| **Combat** | Console | 10 to 20 s (auto) | The game resolves combat floor by floor, from the base to the summit. Each player may cast a single spell during the first 5 s of Combat, from their phone. |
| **Crystal damage** | Console | 5 s | Surviving Attacker units on the summit deal 1 damage each to the crystal. |
| **Result** | Both phones | 30 s (60 s in slow mode) | Both players see the combat log (who died, who survived, crystal HP), then confirm "next phase". |

### Combat resolution (rules)

- On each floor, Attacker units fight Defender units placed there.
- Order of action: **Ranged, then Runner, then Tank**.
- Each unit attacks the enemy unit with the **lowest HP** on the same floor.
- Dead units are removed at the end of each floor.
- Surviving Attacker units **climb** to the next floor.
- Defender units **do not move**: they defend their floor.
- **Trap.** Triggered before combat on its floor. Deals 2 damage to one Attacker unit chosen by the Defender (chosen when the trap was placed, in secret).
- **Floor bonus.** If the Attacker clears a floor (no Defender unit left), the Attacker gains **+1 mana at the next Preparation**. This is the only reward for breaking through, and it is the design tension: fast push or solid climb.

### Victory

- **Defender wins** if the crystal is still alive after phase 5.
- **Attacker wins** if the crystal reaches 0 HP, at any phase.
- **Forfeit.** A player who disconnects for more than the grace period loses the game. Their opponent keeps the win, not the round.

## Rules made precise

1. **Simultaneous placement.** Neither player sees the opponent's units during Preparation. The game holds both hands and shows each player only their own.
2. **Mana.** Starts at 5, +5 per phase. Unspent mana is lost. No hoarding.
3. **Unit limit per floor.** Maximum **4 units** per side per floor.
4. **Trap.** The Defender places one trap per phase, on any floor except the summit. It triggers once on the next Combat. The Defender sees it. The Attacker never does, until it triggers.
5. **Spells.** Two spells, shared by both players:
   - **Burn** — 2 damage to the strongest enemy unit on the current floor.
   - **Heal** — restore 2 HP to one of your own units on the current floor.
   Each player casts **at most one spell per Combat**, during the first 5 s of the Combat. If both cast on the same tick, both resolve.
6. **Crystal damage.** A surviving Attacker unit on the summit deals **1 damage per phase** to the crystal, once per unit, once per phase.
7. **No ties.** The crystal is either alive (Defender) or at 0 HP (Attacker).
8. **Simultaneous phases.** The phase is the turn: both players play at the same time, the game resolves, and the next phase starts. That is the platform's definition of a turn (E7-05).

## Controllers used

This is the section that matters most for E10. It is why this game exists.

| Phase | What the phone shows | Platform components |
| --- | --- | --- |
| **Preparation** | Mana counter, unit hand (3 buttons), floor selector (3 buttons + summit disabled), 4-slot placement grid on the selected floor, **Defender:** trap button | Button, counter, button grid |
| **Combat** | Current floor, **Burn** and **Heal** buttons, timer | Button, label, timer |
| **Result** | Combat log, crystal HP, "Next phase" | Scrollable list, button |

The manette **switches three times per phase**. That is the demonstration.

## Reconnection during a game

Aetherhold is built so that a disconnection never breaks a phase.

| Disconnect during | What happens |
| --- | --- |
| **Preparation** | The 90 s timer runs. A player who reconnects in time keeps placing. Otherwise their placement is confirmed as-is (possibly empty) and the phase proceeds. |
| **Combat** | Combat is resolved by the game. The disconnected player misses the live view but reconnects before **Result** and sees the log. **Their spell is not cast**, since it must be triggered from the phone. |
| **Result** | The 30 s timer runs. A player who reconnects in time confirms. Otherwise "Next phase" fires automatically at the end of the timer. |

The grace period is 60 s (the platform's `RECONNECT_GRACE_SECONDS`). After that, the player is removed and the game is forfeited to their opponent.

## Variants

| Option | Choices | Default |
| --- | --- | --- |
| **Tower height** | *3 floors* (classic) / *2 floors* (fast game) | 3 floors |
| **Phase count** | *5 phases* (classic) / *3 phases* (blitz) / *7 phases* (siege) | 5 phases |
| **Spell set** | *Burn + Heal* (classic) / *No spells* (pure strategy) | Burn + Heal |

## What it shows about the platform

| Capability | Use in Aetherhold |
| --- | --- |
| Private messages (E7-06) | Each player's hand is hidden from the opponent until the reveal |
| Controller switching (E6-05) | Three manettes per phase, each tied to a phase |
| Game lifecycle and turns (E7-05) | Five phases, each with Preparation, Combat and Result |
| Server validation (E3-08) | The game holds the hands, resolves combat and reveals the log; the server validates every input against the current controller |
| Reconnection (E3-04) | Timers on Preparation and Result let a disconnected player return cleanly |
| Targeted vibration (E7-06) | Crystal damage vibrates the Defender's phone only |
| Achievements (E11-03) | See below |

## Accessibility

- **Fully playable without hearing** — the combat log is visual and textual.
- **Playable without sight?** **No.** The combat log could be read aloud, but the game is not designed for it. This is declared in the manifest: the "playable without sight" requirement (Ex-05) is covered by *The Pyramid*.
- **Colour-blind mode.** Each unit type shows a **symbol and a label** in addition to its colour: ▲ Tank, ‣ Runner, ○ Ranged.
- **Keyboard navigation** on every manette, with visible focus ring.
- **Slow mode.** Preparation 180 s, Result 60 s, Combat 2× slower.
- **No flashing.** Combat resolution is a step-by-step log, never a flash.
- **Touch targets** at least 44 × 44 px on every phone screen.
- **Reduced motion.** Combat can be reduced to a text log without any animation.
- **Screen reader.** The Result screen announces the log line by line via `aria-live="polite"`.

Declared accessibility features in the manifest:

```json
"accessibility": [
  "colour-blind mode",
  "slow mode",
  "reduced motion",
  "no flashing",
  "screen reader log",
  "keyboard navigation",
  "haptic feedback",
  "subtitles for important sounds"
]