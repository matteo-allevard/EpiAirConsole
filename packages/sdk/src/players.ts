import type { GamePlayer } from "@byoc/protocol";

export type PlayerEventName = "playerJoin" | "playerLeave" | "playerReconnect";

export interface PlayerEvent {
  name: PlayerEventName;
  player: GamePlayer;
}

/**
 * Turns two successive player lists into the events a game receives:
 * - `playerLeave` when a player loses their connection (they stay in the list and may come back),
 *   and when a player leaves the room (they are no longer in the list: their seat is free),
 * - `playerReconnect` when a disconnected player comes back,
 * - `playerJoin` when a new player enters the room.
 * A player who disconnects, then leaves the room, therefore gets two `playerLeave`.
 * Leaves come first, so that a freed seat is known before a new player takes it.
 */
export function diffPlayers(
  previous: readonly GamePlayer[],
  next: readonly GamePlayer[]
): PlayerEvent[] {
  const before = new Map(previous.map((player) => [player.id, player]));
  const after = new Map(next.map((player) => [player.id, player]));
  const leaves: PlayerEvent[] = [];
  const reconnects: PlayerEvent[] = [];
  const joins: PlayerEvent[] = [];

  for (const old of previous) {
    const current = after.get(old.id);
    if (!current) {
      leaves.push({ name: "playerLeave", player: { ...old, connected: false } });
    } else if (old.connected && !current.connected) {
      leaves.push({ name: "playerLeave", player: current });
    }
  }

  for (const current of next) {
    const old = before.get(current.id);
    if (!old) joins.push({ name: "playerJoin", player: current });
    else if (!old.connected && current.connected) {
      reconnects.push({ name: "playerReconnect", player: current });
    }
  }

  return [...leaves, ...reconnects, ...joins];
}
