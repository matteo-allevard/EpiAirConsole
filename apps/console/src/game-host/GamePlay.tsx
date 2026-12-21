import { GameFrame } from "./GameFrame";
import { onPlayerInput, setController, setFeedback } from "../api/socket";
import type { GameCatalogEntry } from "virtual:byoc-games";
import type { GamePlayer, Player, PlayerInputEvent } from "@byoc/protocol";

export function GamePlay({
  game,
  players,
  hostId,
  onEnd,
}: {
  game: GameCatalogEntry;
  players: readonly Player[];
  hostId: string | null;
  onEnd: () => void;
}) {
  // The room's Player ({id, pseudo, avatar}) is not the SDK's GamePlayer (which also
  // needs isHost and connected). Derive the missing fields here, at the boundary.
  const gamePlayers: readonly GamePlayer[] = players.map((p) => ({
    id: p.id,
    pseudo: p.pseudo,
    avatar: p.avatar,
    isHost: p.id === hostId,
    connected: true, // the server does not track "connected" yet (E3-04)
  }));

  return (
    <main style={{ height: "100vh", display: "flex", flexDirection: "column" }}>
      <div style={{ flex: 1, position: "relative" }}>
        <GameFrame
          game={game}
          players={gamePlayers}
          onSetController={({ playerIds, layout }) => {
            void setController(playerIds, layout);
          }}
          onFeedback={({ playerIds, feedback }) => {
            void setFeedback(playerIds, feedback);
          }}
          subscribeToInputs={(listener) =>
            onPlayerInput((input: PlayerInputEvent) => listener(input))
          }
        />
      </div>
      <div
        style={{
          padding: 12,
          textAlign: "center",
          background: "var(--byoc-night-2)",
        }}
      >
        <button className="btn-secondary" onClick={onEnd}>
          Stop game
        </button>
      </div>
    </main>
  );
}
