import type { PlayerGameOver } from "@byoc/protocol";
import type { JoinedPlayer } from "./JoinRoom";

function ordinal(rank: number): string {
  const tens = rank % 100;
  if (tens >= 11 && tens <= 13) return `${rank}th`;
  return `${rank}${["th", "st", "nd", "rd"][rank % 10] ?? "th"}`;
}

/** What the phone says about the game that just stopped (E4-04, E4-05). */
export function gameOverText(gameOver: PlayerGameOver): string {
  switch (gameOver.reason) {
    case "crashed":
      return "The game stopped working. You are still in the room.";
    case "stopped":
      return "The host stopped the game.";
    case "ended": {
      if (gameOver.rank === null) return "Game over.";
      const points = Math.abs(gameOver.score ?? 0) === 1 ? "point" : "points";
      const score = gameOver.score === null ? "" : ` with ${gameOver.score} ${points}`;
      return `Game over: you finished ${ordinal(gameOver.rank)} of ${gameOver.ranked}${score}.`;
    }
  }
}

/** Shown between games: the player is in the room and waits for the host to start a game. */
export function Waiting({
  player,
  gameOver = null,
}: {
  player: JoinedPlayer;
  gameOver?: PlayerGameOver | null;
}) {
  return (
    <main style={{ padding: 32, textAlign: "center" }}>
      <p style={{ fontSize: 64, margin: 0 }} aria-hidden="true">
        {player.avatar}
      </p>
      <h1 style={{ fontSize: 28, marginTop: 16 }}>You&rsquo;re in, {player.pseudo}!</h1>
      {player.isHost && (
        <p
          style={{
            marginTop: 12,
            display: "inline-block",
            padding: "6px 14px",
            borderRadius: 999,
            background: "var(--soleil)",
            color: "var(--nuit)",
            fontWeight: 700,
            fontSize: 14,
            letterSpacing: "0.05em",
          }}
        >
          HOST
        </p>
      )}
      <div role="status">
        {gameOver && <p style={{ marginTop: 16, fontWeight: 700 }}>{gameOverText(gameOver)}</p>}
        <p style={{ color: "var(--byoc-mist-2)", marginTop: 16 }}>
          Waiting for the host to start the game…
        </p>
      </div>
    </main>
  );
}
