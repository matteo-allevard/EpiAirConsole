# Developer mode

Developer mode (E7-01) lets you play with several controllers **without any phone**, see every message exchanged with the server, and measure the latency.

## How to turn it on

| Where | How |
| --- | --- |
| Local (`npm run dev`) | Always on |
| Online console | Add `?dev` to the console URL, for example `https://byoc-console.onrender.com/?dev` |

Create a room: the **Developer mode** panel appears under the player list.

## Simulated controllers

**Add a simulated controller** opens a real controller app in a phone-sized frame. It joins the room at once as *Bot 1*, *Bot 2*… with its own avatar, like a real player: the room counts it, and the game sends it its layout. Use the mouse to press its buttons, move its d-pad or drag its joystick, or the keyboard (Tab, Space, arrow keys).

- Up to 8 controllers, the limit of a room, simulated and real phones together.
- Each frame has its own connection, so closing one (✕) makes its player leave the room.
- A simulated controller is the URL `/controller?room=<code>&sim=<n>`; `pseudo` and `avatar` can be added to the URL. It joins without the form and never goes full screen.

To try the controller components alone, without a room or a game, open `/demo.html` on the controller ([Controller](controller.md#rendering-a-controller)).

To try a game in the console's game host without a room, use the game host preview at `/dev/game-host` (local only, E7-02).

## Message log

Every message the console sends (→ out) or receives (← in) on its connection to the server, newest first, with its time and content: room state, game start and stop, player inputs. The latest 200 are kept. **Pause** freezes the list, **Clear** empties it.

## Latency

| Measure | What it is | How |
| --- | --- | --- |
| **Press → console** | Time from an input on a controller to its arrival on the console, through the server | Each input carries `sentAt`, the controller's `Date.now()`; the console subtracts it from its own clock |
| **Console ↔ server** | Round trip between the console and the server | A `dev:ping` message every 2 seconds, answered by the server |

Each card shows the average of the latest 50 samples, the last and the maximum, with a badge against the **100 ms target** of the subject (E3-03).

**Press → console is exact for simulated controllers**, which share the computer's clock. With a real phone, the result also contains the difference between the two clocks (usually a few milliseconds when both are synchronised over the Internet); negative values are ignored.

## What the server checks

The server only forwards an input to the console when it matches the layout of the running game: the component exists, it is neither disabled nor hidden, and the value has the right shape (a joystick value out of [-1, 1] is rejected). Rejected inputs never appear in the log. See `acceptInput` in `apps/server/src/io/handlers.ts`.
