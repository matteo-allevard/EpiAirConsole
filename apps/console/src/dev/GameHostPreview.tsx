import { useState } from "react";
import type { GamePlayer } from "@byoc/protocol";
import { GameFrame } from "../game-host/GameFrame";

// Development only: runs a game with fake players, before the lobby can start one (E4-02).
// The controller simulator of the developer mode (E7-01) will replace it.

const MAX_PLAYERS = 8;
const NAMES = ["Alice", "Bob", "Chloé", "Driss", "Emma", "Farid", "Gaïa", "Hugo"];
const AVATARS = ["🦊", "🐸", "🐙", "🦄", "🐲", "🐼", "🦁", "🐺"];
const GAME_ID = new URLSearchParams(window.location.search).get("game") ?? "sdk-test";

/** The first player in the room is the host, as in the real lobby. */
function withHost(players: GamePlayer[]): GamePlayer[] {
  return players.map((player, index) => ({ ...player, isHost: index === 0 }));
}

export default function GameHostPreview() {
  const [players, setPlayers] = useState<GamePlayer[]>([]);
  const [nextId, setNextId] = useState(1);
  const [sdkVersion, setSdkVersion] = useState<string | null>(null);

  function addPlayer() {
    const index = (nextId - 1) % NAMES.length;
    const player: GamePlayer = {
      id: `p${nextId}`,
      pseudo: NAMES[index] ?? `Player ${nextId}`,
      avatar: AVATARS[index] ?? "🦊",
      isHost: false,
      connected: true,
    };
    setPlayers((current) => withHost([...current, player]));
    setNextId((id) => id + 1);
  }

  function toggleConnection(id: string) {
    setPlayers((current) =>
      current.map((player) =>
        player.id === id ? { ...player, connected: !player.connected } : player
      )
    );
  }

  function removePlayer(id: string) {
    setPlayers((current) => withHost(current.filter((player) => player.id !== id)));
  }

  return (
    <main
      style={{ display: "grid", gridTemplateColumns: "minmax(280px, 1fr) 3fr", height: "100%" }}
    >
      <section aria-labelledby="preview-title" style={{ padding: 24, overflowY: "auto" }}>
        <h1 id="preview-title" style={{ fontSize: 28 }}>
          Game host preview
        </h1>
        <p style={{ marginTop: 8, color: "var(--byoc-mist-2)", fontSize: 16 }}>
          Game <code>{GAME_ID}</code>:{" "}
          <span role="status">
            {sdkVersion ? `connected (SDK ${sdkVersion})` : "waiting for connect()"}
          </span>
        </p>

        <button
          className="btn-primary"
          style={{ marginTop: 24 }}
          onClick={addPlayer}
          disabled={players.length >= MAX_PLAYERS}
        >
          Add a player
        </button>

        <ul style={{ listStyle: "none", padding: 0, marginTop: 24, display: "grid", gap: 12 }}>
          {players.map((player) => (
            <li key={player.id} className="card" style={{ padding: 16 }}>
              <p>
                <span aria-hidden="true">{player.avatar}</span> {player.pseudo}
                {player.isHost && " (host)"}
                {!player.connected && " (disconnected)"}
              </p>
              <div style={{ display: "flex", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
                <button className="btn-secondary" onClick={() => toggleConnection(player.id)}>
                  {player.connected ? "Disconnect" : "Reconnect"}
                  <span className="visually-hidden"> {player.pseudo}</span>
                </button>
                <button className="btn-secondary" onClick={() => removePlayer(player.id)}>
                  Remove<span className="visually-hidden"> {player.pseudo}</span>
                </button>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <GameFrame
        gameId={GAME_ID}
        title={`Game ${GAME_ID}`}
        players={players}
        onReady={({ sdkVersion }) => setSdkVersion(sdkVersion)}
      />
    </main>
  );
}
