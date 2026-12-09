# Art direction and accessibility

Is the Byoc art direction compliant with WCAG 2.2 level AA, as France applies it through the RGAA? This page gives the answer, the problems found in version 1.0 of the art direction, how version 1.1 fixes them, and why each criterion is now met.

## Reference and scope

- **WCAG 2.2, level AA:** the target of the project ([accessibility statement](../accessibility-statement.md)).
- **RGAA 4.1.2:** the French reference. It applies WCAG 2.1 level AA, through the European standard EN 301 549. Each criterion below gives its RGAA number. WCAG 2.2 adds criteria that the RGAA does not have yet; those that concern the art direction (2.4.11, 2.5.7, 2.5.8) are checked against WCAG 2.2 directly.
- **Scope:** what an art direction decides: colours, typography, the look of components, motion, sounds, vibrations and the logo. The markup, the semantics and the keyboard behaviour of each screen are checked by the full audit (E12-02).

## Verdict

| Version | Status |
| --- | --- |
| 1.0, 17 November 2026 | **Not compliant.** The text colours pass, but seven points fail: control outlines, focus on light backgrounds, links, the logo intro, the room ambience, state colours on light backgrounds and one text pair on Night 3 |
| 1.1 | **Compliant** for everything the art direction decides. The identity stays the same: same logo, same Night violet theme, same Sun yellow for the action. One colour is added for the outlines, three dark state colours for the light variant, and the rules below |

## What failed in version 1.0, and the fix

| # | Problem | Measure | WCAG 2.2 | RGAA 4.1.2 | Fix in 1.1 |
| --- | --- | --- | --- | --- | --- |
| 1 | Night 3 was the colour of borders, including the outline of fields and of the secondary button. A field whose outline cannot be seen cannot be found. The pseudo field of the controller used it | 1.2:1 on Night 2, 1.4:1 on Night (3:1 needed) | 1.4.11 | 3.3 | New **Line** colour `#8578B5` for the outline of fields and controls: 3.7:1 on Night 2. Night 3 is kept for hover backgrounds and decorative separators. The secondary button gets a 2 px Lilac outline, as the console already draws it |
| 2 | The Sun focus ring was also used on light backgrounds | 1.3:1 on Paper | 2.4.7, 1.4.11 | 10.7, 3.3 | `--byoc-focus` token: Sun on dark backgrounds, Violet (6.8:1) inside `.byoc-light` |
| 3 | Links were Lilac, underlined only on hover | Lilac is 1.9:1 against Mist text (3:1 needed when colour alone marks a link) | 1.4.1 | 10.6 | Links are always underlined |
| 4 | The logo intro opens the console: 7 s of motion and sound, with no way to stop it except the device's "reduce motion" setting | Motion over 5 s, sound over 3 s, both automatic | 2.2.2, 1.4.2 | 13.8, 4.10 | A **Skip** button, first in the focus order, and any key or tap skip the intro. The jingle only plays after a user gesture and follows the Sounds switch |
| 5 | The room ambience loops on the waiting screen; its switch was only "in the options" | Continuous automatic sound | 1.4.2 | 4.10 | The Sounds switch is on the waiting screen itself, before the rest of the content |
| 6 | The light variant had no state colours: Success, Error and Info are made for dark backgrounds | 1.6:1, 2.6:1 and 1.7:1 on Paper | 1.4.3, 1.4.11 | 3.2, 3.3 | **Dark success** `#1E7A4E`, **Dark error** `#C42A3E` and **Dark info** `#1A6BAA`: 5.0:1 to 5.3:1 on Paper |
| 7 | Night 3 is the hover background, and Error text could be written on it | 4.3:1 | 1.4.3 | 3.2 | Rule: on Night 3, write only in Mist or Sun |

One claim was also wrong without being a failure: "all player colours above 5.5:1". Player 8 is 5.49:1 on Night and 4.67:1 on Night 2, still above 4.5:1. The figures are now computed and tested (see [How it is checked](#how-it-is-checked)).

## Why version 1.1 is compliant

| WCAG 2.2 | RGAA 4.1.2 | What the art direction sets | Proof |
| --- | --- | --- | --- |
| 1.4.3 Contrast (minimum) | 3.2 | Every text colour is allowed only on the backgrounds where it reaches 4.5:1, whatever the text size. The table below lists them | `contrast.test.ts` |
| 1.4.11 Non-text contrast | 3.3 | Outlines of fields and controls in Line or Lilac (3:1 at least on every dark background); focus ring in Sun or Violet; player colours 4.6:1 at least; progress bar Sun on Night 3 (8.3:1). Disabled controls are exempt | `contrast.test.ts` |
| 1.4.1 Use of colour | 3.1, 10.6 | Colour never carries information alone: each player keeps their number and nickname, each state has a text or an icon, links are underlined | Rules below |
| 1.3.3 Sensory characteristics | 10.9, 10.10 | A sound or a vibration always has a visual equivalent; an instruction never relies on colour, sound, shape or position only | Rules below |
| 2.4.7 Focus visible | 10.7 | 3 px outline, 3 px offset, never removed: Sun on dark backgrounds, Violet on light ones | `motion.css`, app themes |
| 2.4.11 Focus not obscured (minimum) | — (WCAG 2.2) | No fixed or sticky element covers the focused element | Rules below |
| 1.4.4 Resize text | 10.4 | Text grows with the browser zoom, which is never blocked (no `user-scalable=no`); the controller components use `rem`, so they also follow the phone's text size | [Controller](../technical/controller.md#mobile-browser-support) |
| 1.4.12 Text spacing | 10.12 | Atkinson Hyperlegible for text, line height 1.5, no fixed height on a block of text | `theme.css` of both apps |
| 2.2.2 Pause, stop, hide | 13.8 | The intro can be skipped at any time; the beacon, the glint of the progress bar and the skeleton only run while nothing else can be done (loading); with "reduce motion", loops stop | `motion.css`, rules below |
| 2.3.1 Three flashes or below threshold | 13.7 | No flashing effect: the lamp turns on once, the "light reveal" is a single 900 ms sweep | Rules below |
| 1.4.2 Audio control | 4.10 | No sound before a user gesture; a Sounds switch and a volume slider on the console and the controller; the switch is on the waiting screen, where the ambience plays | Rules below |
| 2.5.8 Target size (minimum) | — (WCAG 2.2) | 44 × 44 px on the controller (`--byoc-touch-target`), 24 × 24 px at least on the console | `tokens.css`, `controller.css` |
| 2.5.7 Dragging movements | — (WCAG 2.2) | A control that needs dragging (joystick, drawing) always comes with one that does not (d-pad, buttons) in the same layout | Rules below |
| 1.1.1 Non-text content | 1.1, 1.2 | The logo has the text alternative "Byoc"; the lighthouse of the loaders is decorative and comes with a text status ("Connecting…") | Rules below |

Logos are exempt from contrast requirements (1.4.3), but the Byoc logo meets them anyway: Sun and Mist on Night, Night and Violet on Paper.

## Contrast table

Values computed with the WCAG formula and rounded down, so a value is never overstated.

**Dark mode.** 4.5:1 is needed for text, 3:1 for outlines and graphics.

| Colour | Night | Night 2 | Night 3 |
| --- | --- | --- | --- |
| Mist `#F5F1FF` | 15.8:1 | 13.4:1 | 10.8:1 |
| Mist 2 `#A89FC4` | 7.0:1 | 5.9:1 | 4.8:1 * |
| Sun `#FFD23F` | 12.1:1 | 10.3:1 | 8.3:1 |
| Lilac `#B9A3F0` | 7.9:1 | 6.7:1 | 5.4:1 * |
| Ember `#FF8A5B` | 7.5:1 | 6.4:1 | 5.1:1 * |
| Success `#3DDC97` | 9.9:1 | 8.4:1 | 6.7:1 * |
| Error `#FF6B7A` | 6.3:1 | 5.4:1 | 4.3:1 ✕ |
| Info `#7CC4FF` | 9.3:1 | 7.9:1 | 6.4:1 * |
| Line `#8578B5` (outlines only) | 4.4:1 | 3.7:1 | 3.0:1 |
| Night 3 `#3A2F5E` (decoration only) | 1.4:1 | 1.2:1 | — |

\* Passes, but the rule keeps Night 3 for Mist and Sun text only, so that nobody has to remember the one pair that fails.

**Player colours.** The number of the player is written in Night on their colour.

| Player | Colour | On Night | On Night 2 | Night text on it |
| --- | --- | --- | --- | --- |
| 1 | `#FFD23F` | 12.1:1 | 10.3:1 | 12.1:1 |
| 2 | `#56B4E9` | 7.6:1 | 6.4:1 | 7.6:1 |
| 3 | `#FF8A5B` | 7.5:1 | 6.4:1 | 7.5:1 |
| 4 | `#3DDC97` | 9.9:1 | 8.4:1 | 9.9:1 |
| 5 | `#E77FD9` | 7.0:1 | 5.9:1 | 7.0:1 |
| 6 | `#F5F1FF` | 15.8:1 | 13.4:1 | 15.8:1 |
| 7 | `#9B8CFF` | 6.3:1 | 5.3:1 | 6.3:1 |
| 8 | `#F25C78` | 5.4:1 | 4.6:1 | 5.4:1 |

**Light variant.**

| Colour | On Paper `#FBF9FF` |
| --- | --- |
| Ink `#1B1530` | 16.7:1 |
| Violet `#5B3FC4` (titles, links, focus) | 6.8:1 |
| Dark sun `#8A6A00` | 4.8:1 |
| Dark success `#1E7A4E` | 5.0:1 |
| Dark error `#C42A3E` | 5.3:1 |
| Dark info `#1A6BAA` | 5.3:1 |
| Sun `#FFD23F`: never on Paper | 1.3:1 ✕ |

## Rules for every screen

These rules come with the art direction: a screen that follows them keeps the compliance above.

**Colours**

- Text: only the pairs of the contrast table. On Night 3, Mist or Sun only. On Paper, the light variant colours only.
- The outline of a field or a control is Line or Lilac, never Night 3.
- Colour never carries information alone: add a text, a number or an icon.

**Components**

- Primary button: Sun background, Night text, one per screen.
- Secondary button: transparent or Night 2 background, 2 px Lilac outline, Mist text; Night 3 background on hover.
- Field: Night 2 background, 2 px Line outline, Mist text, a visible label above it.
- Link: always underlined.
- Disabled control: dimmed (the controller also dashes its outline), with the reason in text when it is not obvious.
- Focus: `outline: 3px solid var(--byoc-focus)` with a 3 px offset, never removed. Wrap Paper areas in `.byoc-light`.
- Touch targets: 44 × 44 px on the controller, 24 × 24 px at least on the console.
- No fixed or sticky element covers the element that has the focus.
- A joystick or a drawing area always comes with a control that works without dragging.

**Motion**

- The logo intro has a Skip button, first in the focus order; any key or tap also skips it. With "reduce motion", the logo is shown directly.
- Loaders (beacon, glint, skeleton) only run while nothing else can be done. Anything else that moves for more than 5 s can be paused.
- No flashing: nothing blinks more than once.
- "Reduce motion": beams stopped, breathing lamp, fades instead of transitions.

**Sound and vibration**

- No sound before a user gesture.
- A Sounds switch and a volume slider on the console and the controller; on the waiting screen, the switch comes before the rest of the content.
- A sound or a vibration never carries information alone; informative sounds are captioned.

**Logo**

- Text alternative "Byoc" (`alt="Byoc"` or `aria-label`); the loaders' lighthouse is decorative (`aria-hidden="true"`) next to a text status.

## How it is checked

- **Contrast:** `packages/ui/src/brand/contrast.test.ts` reads `tokens.css` and checks every pair of the contrast table with the WCAG formula. It runs with `npm test` and in the CI: a token changed below its threshold fails the pull request.
- **Behaviours** (skipping the intro, the Sounds switch, focus order): they depend on each screen and are checked by the automatic accessibility tests (E12-01) and the full audit with real phones and screen readers (E12-02).

## Outside the art direction

To review in the full audit (E12-02):

- **Orientation (WCAG 1.3.4, RGAA 13.9):** a controller layout can ask for portrait or landscape, and the phone then asks to turn it. This is allowed only when the orientation is essential to the game.
- **The PDF guides** (`byoc-style-guide.pdf`, `byoc-identity-guide.pdf`) show version 1.1. They are exported from their HTML sources in `guides/` (see the [brand README](README.md#pdf-guides)); every text colour they use reaches 4.5:1, and the export is tagged, with a title, the language and the text alternatives of the logo. Their full audit as documents (reading order, PDF/UA) is not covered here.
- **Games** follow the [Game Accessibility Guidelines](https://gameaccessibilityguidelines.com/), on top of WCAG for their interface.
