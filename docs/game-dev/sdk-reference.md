# SDK reference

> **Partial (Sprint 2).** This page documents what `@byoc/sdk` does today: connecting to the console and following the players (E7-02). Inputs, controller layouts, feedback, lifecycle and accessibility options follow the plan of [ADR 0005](../adr/0005-sdk-architecture.md) and are added here as they are built.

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
```

## Try it in the console

The `games/sdk-test` game shows the players and every event it receives. To run it without phones:

1. `npm run dev`
2. Open <http://localhost:5173/dev/game-host> (development only).
3. Add players, disconnect, reconnect and remove them, and watch the game react.

Pick another game in the list of the page, or open it directly with `?game=<id>`. A game appears in the list once its `manifest.json` is valid: see the [manifest reference](manifest-reference.md). The controller simulator of the developer mode (E7-01) will replace this page.

## How it works

The game and the console exchange `postMessage` messages in an envelope `{ byoc: 1, type, payload }`, defined in `@byoc/protocol` (`packages/protocol/game.ts`):

| Message | Direction | Payload |
| --- | --- | --- |
| `hello` | game → console | `{ sdkVersion }` |
| `welcome` | console → game | `{ players }`, the answer to `hello` |
| `players` | console → game | `{ players }`, each time the list changes |

The console only reads messages whose source is the game's iframe, and rejects and logs any message that breaks the contract, without stopping the game. The SDK turns each new list into the events above.
