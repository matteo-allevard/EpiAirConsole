# Controller

> Rendering and mobile browser support: done (E5-02, E6-01, E6-02). Other sections: planned. To test without a phone, see the [developer mode](dev-mode.md).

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
| `validateControllerLayout` | Lists the problems of a layout sent by a game (missing id or label, duplicate id, unknown type) |
| `validateControllerInput` | Checks a value from a phone against the component it targets; disabled, hidden and display-only components accept nothing |

Every control works with touch, a keyboard and a screen reader:

- Buttons answer to Space and Enter; a screen reader activation sends a press and a release.
- Each d-pad direction is a real button, labelled "Up", "Down", "Left", "Right"; arrow keys move the pad.
- The joystick follows the arrow keys and describes itself to screen readers. Games should also offer a d-pad or buttons for players who cannot drag.
- Touch targets are at least 44 × 44 px and sizes are in `rem`, so they grow with the phone's text size.

To try every component on a phone without starting a game, run `npm run dev:host` and open `http://<your-ip>:5174/demo.html`. The page logs each input and shows the number of messages per second.

*Still to write: switching controller during a game (E6-05).*

## Sensors and vibration

*To be written: gyroscope and accelerometer, the iOS permission prompt, vibration, the touch alternative for every sensor control.*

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
