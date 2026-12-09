# Controller

> **Planned (Sprints 1 to 4).**

## Joining a room

*To be written: QR code or room code, nickname and avatar, slot assignment, automatic reconnection.*

## Rendering a controller

The game describes each phone's controller as a layout (see the [SDK reference](../game-dev/sdk-reference.md#controller-layouts)). The server sends a phone its layout with `controller:layout`, and `null` to go back to the waiting screen. A new layout replaces the previous one. The phone listens before it joins the room, because the server may send a layout as soon as the player is in.

The phone sends each action with `player:input { component, value }`. The server checks it against the layout it sent to that phone before passing it on.

Today the phone draws `label` and `button` (a tap sends a press then a release). The other components, holding a button and switching controller during a game come with E6.

## Sensors and vibration

*To be written: gyroscope and accelerometer, the iOS permission prompt, vibration, the touch alternative for every sensor control.*

## Mobile browser support

Minimum targets: Safari on iOS and Chrome on Android.

*To be written: full screen, keeping the screen awake, orientation lock, preventing zoom and accidental scrolling, known browser limitations.*

## Local HTTPS for testing on a phone

iOS only gives access to motion sensors on pages served over HTTPS. *To be written: how to start the dev servers with a local certificate and trust it on the phone.*
