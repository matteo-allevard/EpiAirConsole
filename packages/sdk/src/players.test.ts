import { describe, expect, it } from "vitest";
import type { GamePlayer } from "@byoc/protocol";
import { diffPlayers } from "./players";

const player = (id: string, connected = true): GamePlayer => ({
  id,
  pseudo: id.toUpperCase(),
  avatar: "🦊",
  isHost: false,
  connected,
});

describe("diffPlayers", () => {
  it("finds nothing when the list does not change", () => {
    expect(diffPlayers([player("a")], [player("a")])).toEqual([]);
  });

  it("finds a player who joins", () => {
    expect(diffPlayers([], [player("a")])).toEqual([{ name: "playerJoin", player: player("a") }]);
  });

  it("finds a connected player who leaves the room, marked as disconnected", () => {
    expect(diffPlayers([player("a")], [])).toEqual([
      { name: "playerLeave", player: player("a", false) },
    ]);
  });

  it("finds a player who loses the connection", () => {
    expect(diffPlayers([player("a")], [player("a", false)])).toEqual([
      { name: "playerLeave", player: player("a", false) },
    ]);
  });

  it("announces again a disconnected player who then leaves the room, so their seat is freed", () => {
    expect(diffPlayers([player("a", false)], [])).toEqual([
      { name: "playerLeave", player: player("a", false) },
    ]);
  });

  it("finds a player who reconnects", () => {
    expect(diffPlayers([player("a", false)], [player("a")])).toEqual([
      { name: "playerReconnect", player: player("a") },
    ]);
  });

  it("ignores other changes, such as a new host", () => {
    expect(diffPlayers([player("a")], [{ ...player("a"), isHost: true }])).toEqual([]);
  });

  it("lists leaves, then reconnections, then joins", () => {
    const events = diffPlayers([player("a"), player("b", false)], [player("b"), player("c")]).map(
      (event) => `${event.name}:${event.player.id}`
    );
    expect(events).toEqual(["playerLeave:a", "playerReconnect:b", "playerJoin:c"]);
  });
});
