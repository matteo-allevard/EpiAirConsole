# Controller

> Rendering and mobile browser support: done (E5-02, E6-01 to E6-04). Other sections: planned. To test without a phone, see the [developer mode](dev-mode.md).

## Joining a room

*To be written: QR code or room code, nickname and avatar, slot assignment, automatic reconnection.*

## Rendering a controller

A game describes each phone's controller as a JSON **layout** ([ADR 0005](../adr/0005-sdk-architecture.md), §5). The types and validators live in `packages/protocol/controller.ts`; the React components that draw a layout live in `packages/ui/src/controller/`.

| Piece | Role |
| --- | --- |
| `ControllerView` | Draws a layout and calls `onInput(componentId, value)` for every input |
| `ControllerButton` | Momentary button: `{ pressed: true }` on touch, `{ pressed: false }` on release |
| `ControllerDpad` | Directional pad: `{ direction }` while held, `{ direction: null }` on release; the finger can slide between directions |
| `ControllerJoystick` | Analog stick: `{ x, y }` in [-1, 1], y = -1 is up; at most 30 messages per second, only when the value changes; `{ x: 0, y: 0 }` sent at once on release |
| `ControllerText` | Text field with a Send button: Enter or Send sends `{ text }` without the spaces around it, then empties the field and keeps the keyboard open; nothing is sent for an empty field; the characters left are shown under the field. The server hides offensive words before the game gets the text ([text filter](text-filter.md)) |
| `ControllerChoice` | Question with 2 to 12 answers, one large button each: a tap sends `{ index }` at once; the picked answer is marked with a check mark; a tap on another answer changes the vote, a tap on the picked one sends nothing |
| `ControllerTouch` | Free touch zone, like a trackpad: `{ points }` with one point per finger, from 0 to 1 from the top left corner, at most 30 messages per second and only when a finger moved; `{ points: [] }` sent at once when the last finger is lifted. A finger that slides out stays on the edge. The fingers are shown as dots |
| `ControllerDraw` | Drawing area: one finger draws, the line shows on the phone, and each stroke is sent while it is drawn: at most 30 messages per second, 64 points each, without losing a point. Each message starts with the last point of the previous one, so the game draws every message as its own line; a tap sends a single point (a dot) |
| `parseLayout` | Lists every problem of a layout sent by a game (missing id or label, duplicate id, unknown type or field, bad value) |
| `checkInput` | Checks a value from a phone against the player's layout; disabled, hidden and display-only components accept nothing, and the reason of a refusal is returned |

Every control works with touch, a keyboard and a screen reader:

- Buttons answer to Space and Enter; a screen reader activation sends a press and a release.
- Each d-pad direction is a real button, labelled "Up", "Down", "Left", "Right"; arrow keys move the pad.
- The joystick follows the arrow keys and describes itself to screen readers. Games should also offer a d-pad or buttons for players who cannot drag.
- The text field has a visible label, the characters left are read with it, and "Sent: …" is announced after each message. Its text is at least 16 px, so iOS Safari does not zoom in on focus.
- The touch zone is a button named by its label: the arrow keys move one finger (from the centre, 5 % per press) and Escape lifts it. Drawing has no keyboard or screen reader equivalent: games must offer another way to play, such as a text or a choice.
- A choice is a group of buttons named by the question; each answer says whether it is picked (`aria-pressed`), and the picked one shows a check mark, not only a colour.
- Touch targets are at least 44 × 44 px and sizes are in `rem`, so they grow with the phone's text size.

To try every component on a phone without starting a game, run `npm run dev:host` and open `http://<your-ip>:5174/demo.html`. The page logs each input and shows the number of messages per second.

### Getting a layout and sending inputs

The game gives each player a layout with `setController` (see the [SDK reference](../game-dev/sdk-reference.md#controller-layouts)). The server keeps the layout of each player and sends it to that phone only, with `controller:layout`; `null` sends the phone back to the waiting screen. A new layout replaces the previous one. The phone listens before it joins the room, because the server may send a layout as soon as the player is in.

The phone sends each action with `player:input { componentId, value, sentAt }`. The server checks it against the layout it sent to that phone, logs and drops it when it does not match, and passes it on to the console otherwise. `sentAt` only serves the latency of the [developer mode](dev-mode.md); the game receives `{ playerId, component, value }`.

The phone draws `label`, `button`, `dpad`, `joystick`, `choice`, `text`, `touch` and `draw` today (`CONTROLLER_COMPONENT_TYPES`). A layout may already use the other components of ADR 0005 §5: the server accepts them, but the phone does not show them until their own stories (E6).

The touch zone and the drawing area are always 4:3 (`SURFACE_ASPECT_RATIO`) and at most 65 % of the screen height, so that a game can show a drawing on the TV with the same shape. The line of a drawing is 1.2 % of the area's width (`DRAW_LINE_WIDTH`).

A layout with a new `id` starts afresh: typed text, picked answers and drawings are cleared. Sending a layout again with the same `id` updates the screen and keeps what the player is typing, for example to change a label while the player writes.

### Switching controller during a game

A game changes a player's controller at any time by calling `setController` again (E6-05). Nothing reloads and the phone keeps its connection:

1. The game sends `setController` to the console, which sends `controller:set { playerIds, layout }` to the server.
2. The server checks the layout, replaces the stored layout of those players and sends the new one to their phones only (`controller:layout`).
3. The controller app replaces the layout it shows; `ControllerView` locks the new orientation if it has one, and releases the lock when the new layout has none or when the controller leaves the screen.
4. From then on, the server checks each input against the new layout: an input on a component of the old layout is refused and logged.

Components are keyed by layout `id` and component `id`, so a new layout `id` remounts every component (fresh text field, no picked answer, empty drawing) and the same `id` keeps their state. A component that disappears sends nothing when it goes, not even a release: the game treats a switch as releasing everything. The server test "switches a phone from a vote to a joystick during the game" covers the whole path.

## Sensors and vibration

*To be written: gyroscope and accelerometer, the iOS permission prompt, the touch alternative for every sensor control.*

### Private messages and feedback

Everything a game sends to phones goes to the channel of each targeted player (`player:CODE:ID`), never to the room: a layout for one player (a secret role, a hand of cards) reaches that phone only, and so does a feedback (E7-06).

The console sends `feedback:set { playerIds, feedback }`. The server accepts it from the room's console only, checks it again with `parseFeedbackSpec` (at most 10 vibration steps and 5 s in all; known fields only), skips the players who left, and sends `player:feedback` to each targeted phone. The controller app then:

- plays the `sound` and drives the `qte` tone with WebAudio (`apps/controller/src/audio.ts`);
- calls `navigator.vibrate(pattern)` when the browser has it (Android, with vibration on; never on iPhone);
- and, on every phone, shows a yellow frame around the screen (`body.byoc-ctrl-buzz`, `showVibrationCue` of `@byoc/ui`) for as long as it vibrates, between 0.15 and 1 s. It is the only cue on iPhone and for players who turned vibrations off. The frame does not move, so it needs no reduced-motion variant.

## Mobile browser support

Minimum targets: Safari on iOS and Chrome on Android.

`ControllerShell` (`packages/ui`) wraps the controller app so that it behaves like an app rather than a web page (E5-02):

| Behaviour | How | Android Chrome | iPhone Safari |
| --- | --- | --- | --- |
| Screen stays on | Screen Wake Lock API, taken again when the page comes back to the foreground | Yes | Yes (iOS 16.4 and later) |
| Full screen | `requestFullscreen` at the first tap | Yes | No API for pages: add the page to the home screen, the web app manifest opens it full screen |
| Orientation | `screen.orientation.lock` when the layout sets `orientation`; a "turn your phone" screen when the phone is held the wrong way | Lock works in full screen | No lock: the "turn your phone" screen is shown |
| No accidental zoom | `touch-action: manipulation` on the page (no double-tap zoom), `touch-action: none` on the controls | Yes | Yes |
| No accidental scroll or refresh | `overscroll-behavior: none`; the controls handle their own touches | Yes | Yes |
| No selection or long-press menu | `user-select: none`, `-webkit-touch-callout: none`, context menu blocked | Yes | Yes |

**Zoom stays possible on purpose.** The viewport does not set `user-scalable=no`: blocking zoom would fail WCAG 1.4.4, and the subject requires the controller to work with the phone's zoom and text size. Only accidental zoom on the controls is prevented.

Each feature is detected before use and never throws: when one is missing, the controller still works.

## Local HTTPS for testing on a phone

iOS only gives access to motion sensors on pages served over HTTPS. *To be written: how to start the dev servers with a local certificate and trust it on the phone.*
