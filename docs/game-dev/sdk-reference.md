# SDK reference

> **Partial.** This page documents what `@byoc/sdk` does today: connecting to the console, following the players (E7-02), giving each player a controller and receiving their inputs (E7-03), the game lifecycle with turns, scores, achievements and the end of the game (E7-05), and the health checks that stop a broken game (E7-07). Feedback and accessibility options follow the plan of [ADR 0005](../adr/0005-sdk-architecture.md) and are added here as they are built.

A game is a static web page run in a sandboxed iframe on the console. It imports `@byoc/sdk`, the only link between the game and the platform.

## Connect to the console

```ts
import { connect } from "@byoc/sdk";

const game = await connect();
```

`connect()` says hello to the console and resolves once the console answers, with the players already in the room. Wait for it before drawing anything that depends on the players.

It fails after 10 seconds without an answer, for example when you open the game's page on its own instead of from the console. The error message says so.

| Option | Default | Use |
| --- | --- | --- |
| `bridge` | `postMessage` with the console | Pass your own `Bridge` to unit-test your game without a console (see [Testing a game](#testing-a-game)) |
| `timeoutMs` | `10000` | How long to wait for the console |
| `errorSource` | `window`, or `null` with your own `bridge` | Where the SDK listens for uncaught errors to report them (see [Health checks](#health-checks)). Pass `null` to turn this off |

## Players

```ts
for (const player of game.players) {
  console.log(player.avatar, player.pseudo);
}
```

`game.players` is everyone in the room, in the order they joined. Each player is read-only:

| Field | Type | Meaning |
| --- | --- | --- |
| `id` | `string` | Stable for the whole session, also after a reconnection. Use it as the key of your game state |
| `pseudo` | `string` | Nickname chosen on the phone |
| `avatar` | `string` | Avatar chosen on the phone (an emoji) |
| `isHost` | `boolean` | The host chose the game and controls the console |
| `connected` | `boolean` | `false` while the player's phone is disconnected. They keep their seat |

`game.players` always holds the latest list, including changes that fire no event, such as a new host.

## Player events

```ts
const stop = game.on("playerJoin", (player) => {
  addToScoreboard(player);
});

stop(); // removes the handler
```

| Event | When | `game.players` |
| --- | --- | --- |
| `playerJoin` | A new player enters the room | Includes the player |
| `playerLeave` | A player's phone loses its connection | Still includes the player, with `connected: false`. They may come back |
| `playerLeave` | A player leaves the room, connected or not | No longer includes the player: their seat is free |
| `playerReconnect` | A disconnected player comes back | Includes the player, with `connected: true` |

A player who loses their connection and then leaves the room gets two `playerLeave`. To tell them apart, check the list, which is already up to date when your handler runs:

```ts
game.on("playerLeave", (player) => {
  const stillInRoom = game.players.some((other) => other.id === player.id);
  if (stillInRoom) pauseFor(player);
  else freeSeat(player);
});
```

When several changes arrive together, leaves come first, then reconnections, then joins.

## Controller layouts

Each phone shows a controller that your game describes in JSON, a *layout*. The platform draws it with its own accessible components; your game never draws on the phone.

```ts
game.setController("all", {
  id: "fight",
  components: [
    { type: "label", id: "status", text: "Get ready!" },
    { type: "button", id: "fire", label: "Fire", icon: "●" },
    { type: "joystick", id: "move", label: "Move" },
  ],
});
```

| Target | Who gets the layout |
| --- | --- |
| `"all"` | Every player in the room now. Players who join later get nothing until you give them a layout: give one in your `playerJoin` handler |
| `"p1"` | One player, by id |
| `["p1", "p2"]` | Several players. Each one can have a different layout: a hand of cards, a secret role |

A new layout replaces the previous one on those phones. A phone without a layout shows a waiting screen.

`setController` throws a `TypeError` listing every problem when the layout breaks a rule below, so you see mistakes while you write the game.

### Rules

- The layout has an `id`, a name of your choice such as `"preparation"`.
- `orientation: "portrait"` or `"landscape"` is optional: the phone tries to lock it, or asks the player to turn the phone.
- At most 32 components.
- Every component has an `id`, unique in the layout. Every component that sends something also has a `label`, read by screen readers.
- `disabled: true` greys a component out; `hidden: true` removes it. The server refuses inputs on both: use them for turns, so a player cannot act out of turn.
- Unknown fields are refused, so a typo never goes unnoticed.

### Components

| Type | Own fields | Sends |
| --- | --- | --- |
| `button` | `icon?` (a short symbol shown instead of the label), `size?` (`"normal"` or `"large"`, which fills the width: use it for the main action) | `{ pressed: true }` when pressed, `{ pressed: false }` when released |
| `dpad` | | `{ direction: "up" \| "down" \| "left" \| "right" \| null }`, `null` when released |
| `joystick` | | `{ x, y }`, each from -1 to 1, `y` is -1 at the top |
| `choice` | `options` (2 to 12 strings) | `{ index }` in `options` |
| `text` | `maxLength?` (1 to 200, default 200), `placeholder?` | `{ text }`, offensive words already replaced with `*` by the server ([text filter](../technical/text-filter.md)) |
| `touch` | | `{ points: [{ x, y }] }`, one point per finger from 0 to 1 from the top left corner, at most 30 times per second; `{ points: [] }` when the last finger is lifted |
| `draw` | | `{ points: [{ x, y }] }`, 1 to 64 points of a stroke from 0 to 1 from the top left corner; see [Drawings](#drawings) |
| `motion` | | `{ alpha, beta, gamma }`, the phone's orientation in degrees (0 to 360, -180 to 180, -90 to 90) |
| `label` | `text` | Nothing |
| `list` | `items` (strings) | Nothing |
| `image` | `src` (a file of your game), `alt` | Nothing |
| `timer` | `seconds` | Nothing |

List the types your layouts use in the `components` of your [manifest](manifest-reference.md). The phones draw `label`, `button`, `dpad`, `joystick`, `choice`, `text`, `touch` and `draw` today; the other components come with their own controller stories (E6). Until then, try them in the [preview page](#try-it-in-the-console).

## Player inputs

```ts
game.on("input", ({ playerId, component, value }) => {
  if (component === "fire" && "pressed" in value && value.pressed) shoot(playerId);
  if (component === "move" && "x" in value) steer(playerId, value.x, value.y);
});
```

Each input is one action of one player on one component of their layout. `component` is the component's `id`, and `value` has the shape of the table above.

The server checks every input before it reaches your game: the player has a layout, the component is in it, it is neither disabled nor hidden, and the value matches its type. Anything else is refused and logged on the server, so your handler never needs to check the shape of `value`.

### Votes and texts

```ts
const votes = new Map<string, number>(); // player id → index of the answer

game.setController("all", {
  id: "vote-round-1",
  components: [
    { id: "vote", type: "choice", label: "Who was lying?", options: ["Alice", "Bob", "Chloé"] },
    { id: "say", type: "text", label: "Table talk", maxLength: 60 },
  ],
});

game.on("input", ({ playerId, component, value }) => {
  if (component === "vote" && "index" in value) votes.set(playerId, value.index);
  if (component === "say" && "text" in value) showOnTv(playerId, value.text);
});
```

- A player may change their vote: a tap on another answer sends a new `index`. Keep the last one, and close the vote by sending the layout again with the choice `disabled`.
- The phone sends a text only when the player presses Send or Enter, without the spaces around it and never empty. Offensive words are already replaced with `*` by the server ([text filter](../technical/text-filter.md)).
- A layout with a new `id` starts afresh on the phone: picked answers and typed text are cleared. Give each round its own `id` (`"vote-round-2"`), and send the same `id` to update a screen without losing what a player is typing.

### Drawings

The phone sends each stroke while the player draws it, in several messages. Each message starts with the last point of the previous one, so draw every message as its own line and the strokes come out continuous; a message with a single point is a tap, draw it as a dot.

```ts
const LINE_WIDTH = 0.012; // share of the width, the same as on the phone

game.on("input", ({ component, value }) => {
  if (component !== "canvas" || !("points" in value)) return;
  const [first, ...rest] = value.points;
  if (!first) return;
  const { width, height } = ctx.canvas; // a 4:3 canvas on the TV
  ctx.lineWidth = width * LINE_WIDTH;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(first.x * width, first.y * height);
  if (rest.length === 0) ctx.lineTo(first.x * width + 0.1, first.y * height); // a dot
  for (const point of rest) ctx.lineTo(point.x * width, point.y * height);
  ctx.stroke();
});
```

- The drawing area and the touch zone are always 4:3 (width:height) on the phone: draw in a 4:3 area on the TV and the drawing keeps its shape.
- To clear the phone's drawing, send a layout with a new `id`, for example at each round (`"draw-round-2"`).
- Drawing needs sight and a finger: give players another way to play, such as guessing with a `text` or a `choice`.

## Changing the controller during the game

Call `setController` again whenever the game changes phase: the phones switch at once, without a reload or a reconnection. Each player can change on their own.

```ts
// Everyone votes...
game.setController("all", {
  id: "vote",
  components: [{ id: "pick", type: "choice", label: "Which track?", options: ["Desert", "Snow"] }],
});

// ...then races.
game.setController("all", {
  id: "race",
  orientation: "landscape",
  components: [
    { id: "move", type: "joystick", label: "Steer" },
    { id: "boost", type: "button", label: "Boost", icon: "B" },
  ],
});
```

- From the moment you call it, the server only accepts inputs on the new layout: a late vote on `pick` above is refused. Inputs already on their way when the layout changes may still arrive, so ignore those that no longer make sense.
- A control that disappears sends no release: when you switch, treat every button of the old layout as released and every joystick as centred. To switch when a button is pressed, switch on its release (`pressed: false`).
- A new `id` starts afresh on the phone (typed text, picked answers and drawings are cleared). Keep the same `id` to update a screen, for example to disable a button when it is no longer the player's turn.
- If the layout sets an `orientation`, the phone locks it or asks the player to turn the phone. A layout without `orientation` releases the lock: the phone turns freely again.

The `games/sdk-test` game shows it: its "Switch to the race controller" button changes the controller of that player only.

## Private messages and feedback

A layout and a feedback go to the phones you name, and to no other: the server sends them to each of those phones only, never to the room. Use it for a hand of cards, a secret role or a hint for one player (E7-06).

```ts
const [wolf, ...villagers] = shuffle(game.players); // shuffle: your own helper

game.setController(wolf.id, {
  id: "role",
  components: [{ id: "role", type: "label", text: "You are the werewolf. Stay hidden." }],
});
game.setController(
  villagers.map((player) => player.id),
  { id: "role", components: [{ id: "role", type: "label", text: "You are a villager." }] }
);

game.feedback(wolf.id, { vibrate: [80, 40, 80] }); // only the wolf's phone buzzes
```

`game.feedback(target, feedback)` takes the same targets as `setController`. Every field is optional:

| Field | What the phone does |
| --- | --- |
| `vibrate` | Vibrates with a pattern in milliseconds, as `navigator.vibrate`: `[200]` once, `[80, 40, 80]` vibrate, pause, vibrate. At most 10 steps and 5 seconds in all; `[]` stops a vibration |
| `sound` | Plays a sound made from a recipe, with no file to load: `waveform`, `frequency` and `frequencyEnd` (Hz), `durationMs` (1 to 5000), and optionally `pan`, `volume`, `pitchShift`, `delayMs`, `harmonic` |
| `qte` | Starts, steers (`hotness` from 0 to 1) or stops a continuous tone: `{ state: "start" }`, `{ state: "update", hotness: 0.8 }`, `{ state: "stop" }` |

```ts
game.feedback(player.id, {
  sound: { waveform: "triangle", frequency: 660, frequencyEnd: 330, durationMs: 150, pan: -0.5 },
  vibrate: [60],
});
```

- The console and the server both check every feedback, and keep only the fields above. An invalid one never reaches a phone: the console logs why, without stopping the game.
- With every vibration, the phone also shows a yellow frame around the screen for as long as it vibrates (between 0.15 and 1 s). iPhones cannot vibrate from a web page, and Android phones only vibrate when vibration is on in their settings: the frame is the cue they all share. Never carry information by vibration or sound alone ([brand vibrations](../brand/README.md#controller-vibrations)).
- Each phone plays its own sounds: with headphones, only that player hears them.

The [preview page](#try-it-in-the-console) logs each feedback with the players it was for. In the `sdk-test` game, "Fire" makes that player's phone vibrate.

## Game lifecycle

```ts
game.on("start", () => startRound());
game.on("pause", () => stopTimers());
game.on("resume", () => restartTimers());
```

The console sends `start` right after `connect()` resolves. Set your controllers and draw your first screen when you get it. The host can pause the game from the console at any time: the phones show "Game paused" instead of the controller, and the console drops their inputs until it resumes. Stop your timers and animations on `pause`.

`game.state` tells where the game is:

| State | When |
| --- | --- |
| `ready` | `connect()` resolved, `start` not received yet |
| `running` | After `start`, and after `resume` |
| `paused` | After `pause` |
| `ended` | After `game.end()` |

An event that does not match the state, such as `resume` while running, is ignored and fires no handler.

### Turns

```ts
game.setTurn(currentPlayer.id); // one player
game.setTurn([a.id, b.id]);     // several players
game.setTurn("all");            // everyone
game.setTurn([]);               // nobody
```

`setTurn` only informs the players: their phone shows "Your turn" and vibrates once, and the console shows whose turn it is. It does not block anyone. To stop the other players from acting, give them a layout without the buttons, or with `disabled` buttons (see [Controller layouts](#controller-layouts)).

### Scores

```ts
game.setScores({ [alice.id]: 120, [bob.id]: 80 });
```

Send the scores that changed, or all of them. The console keeps the last score of each player and shows them on the results screen. A score must be a finite number; it may be negative.

### Achievements

```ts
game.unlockAchievement(player.id, "first-blood", "First blood");
```

The console shows a short notice ("🏆 Alice unlocked First blood") and lists the achievements on the results screen. `id` has 1 to 40 characters and `title` 1 to 60; `title` defaults to `id`.

### End the game

```ts
game.end({
  ranking: [winner.id, second.id, third.id], // the winner first
  scores: { [winner.id]: 300, [second.id]: 120, [third.id]: 40 }, // optional
});
```

`end` shows the results screen on the console: the ranking, the scores, the achievements, and three buttons: play again, change game, back to the lobby. Every phone shows its result ("Game over: you finished 2nd of 3 with 120 points.") and the players stay in the room. Players you leave out of `ranking` are listed as not ranked.

After `end`, `setTurn`, `setScores`, `unlockAchievement` and `end` throw: the game is over and the console has unloaded it.

## Health checks

The console unloads a game that does not work, and everyone returns to the lobby with the room intact. The host sees why, and the phones show "The game stopped working. You are still in the room.":

| Problem | Detected after |
| --- | --- |
| The game never calls `connect()` | 10 seconds |
| The game stops answering, for example an infinite loop | 3 missed heartbeats, 3 to 4 seconds |
| The game throws an uncaught error, or a promise rejects without a `catch` | At once |

The SDK answers the heartbeats and reports uncaught errors on its own: you have nothing to call. The error and its stack are in the browser console of the console page (`[game-host]`) and under "Details for the developer" in the lobby. Catch the errors your game can recover from.

A frozen game can only be stopped if the browser runs the game's iframe on its own thread. When it does not, the whole console page freezes with the game.

## Testing a game

`connect()` takes any object that implements `Bridge`. In a unit test, give it a fake console:

```ts
import { connect, type Bridge, type ConsoleToGameMessage } from "@byoc/sdk";

let deliver: (message: ConsoleToGameMessage) => void = () => {};
const bridge: Bridge = {
  send: () => {},
  onMessage: (handler) => {
    deliver = handler;
    return () => {};
  },
};

const pending = connect({ bridge });
deliver({ type: "welcome", payload: { players: [] } });
const game = await pending;

deliver({
  type: "players",
  payload: { players: [{ id: "p1", pseudo: "Alice", avatar: "🦊", isHost: true, connected: true }] },
});
// game.players now holds Alice, and your playerJoin handlers have run.

deliver({ type: "input", payload: { playerId: "p1", component: "fire", value: { pressed: true } } });
// Your input handlers have run.

deliver({ type: "start", payload: {} });
// Your start handlers have run, and game.state is "running".
```

What your game sends, such as `setController` or `end`, goes to `bridge.send`: record it to check it. With your own bridge, the SDK does not listen for uncaught errors unless you pass `errorSource`.

## Try it in the console

The `games/sdk-test` game shows the players, gives each one a controller with every kind of component, and shows every event it receives. To run it without phones:

1. `npm run dev`
2. Open <http://localhost:5173/dev/game-host> (development only).
3. Add players, disconnect, reconnect and remove them, and watch the game react.
4. Under each player, use the controller the game gave them: press the buttons, or edit a value and send it. The page checks each input like the server does and shows why it refuses one, for example the disabled "Locked" button.
5. Try the lifecycle with the buttons of the test game's controller: "Score a point", "Pass the turn", "Unlock an achievement" and "End the game". "Throw an error" and "Freeze for 5 s" break the game on purpose, to see the health checks unload it. Pause, resume and reload the game with the buttons of the page.

Pick another game in the list of the page, or open it directly with `?game=<id>`. A game appears in the list once its `manifest.json` is valid: see the [manifest reference](manifest-reference.md). The controller simulator of the developer mode (E7-01) will replace this page.

## How it works

The game and the console exchange `postMessage` messages in an envelope `{ byoc: 1, type, payload }`, defined in `@byoc/protocol` (`packages/protocol/game.ts`):

| Message | Direction | Payload |
| --- | --- | --- |
| `hello` | game → console | `{ sdkVersion }` |
| `welcome` | console → game | `{ players }`, the answer to `hello` |
| `players` | console → game | `{ players }`, each time the list changes |
| `setController` | game → console | `{ target: "all" \| ids, layout }` |
| `feedback` | game → console | `{ target: "all" \| ids, feedback }` |
| `input` | console → game | `{ playerId, component, value }` |
| `start`, `pause`, `resume` | console → game | `{}` |
| `heartbeat` | both ways | `{ seq }`, sent every second by the console and echoed by the SDK |
| `setTurn` | game → console | `{ playerIds }` |
| `setScores` | game → console | `{ scores }`, by player id |
| `achievement` | game → console | `{ playerId, id, title }` |
| `end` | game → console | `{ ranking, scores }` |
| `error` | game → console | `{ message }`, an uncaught error, at most 500 characters |

The console only reads messages whose source is the game's iframe, and rejects and logs any message that breaks the contract, without stopping the game. The SDK turns each new list into the events above.

A layout travels game → console → server → the targeted phones only (`controller:set`, then `controller:layout`). The server keeps each player's current layout. An input travels phone → server, which checks it against that layout, → console → game (`player:input`). The layout schema and the input checks are in `packages/protocol/controller.ts`, shared by the SDK, the console and the server. A feedback takes the same way to the phones (`feedback:set`, then `player:feedback`), checked again by the server with `parseFeedbackSpec` (`packages/protocol/game.ts`).

The console tells the server about the game's state with `game:status` (`{ paused, turn }`), and each phone gets its own `player:status` (`{ paused, yourTurn }`). When the game ends, the console sends `game:end` with the results; when the host stops it, or the console unloads it, `game:stop` with the reason `stopped` or `crashed`. The server keeps only the players of the room in the results, and each phone gets `player:game-over` with its reason, rank and score.
