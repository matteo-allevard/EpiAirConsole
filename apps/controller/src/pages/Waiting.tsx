import type { JoinedPlayer } from "./JoinRoom";

/** Shown between games: the player is in the room and waits for the host to start a game. */
export function Waiting({ player }: { player: JoinedPlayer }) {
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
      <p role="status" style={{ color: "var(--byoc-mist-2)", marginTop: 16 }}>
        Waiting for the host to start the game…
      </p>
    </main>
  );
}
