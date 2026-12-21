import { Logo } from "../components/Logo";
import { RoomCode } from "../components/RoomCode";
import { RoomQRCode } from "../components/RoomQRCode";
import { PlayersList } from "../components/PlayersList";
import { GameFacts } from "../components/GameFacts";
import { startBlockedReason } from "../game-host/catalog";
import type { CrashReason } from "../game-host/GameHost";
import type { ConsoleRoom } from "../api/useConsoleRoom";
import { DevPanel } from "../dev/DevPanel";
import { isDevMode } from "../dev/simulator";
import { games } from "virtual:byoc-games";
import { MAX_PLAYERS } from "@byoc/protocol";

/** A game the platform had to unload (E7-07), told in the lobby (E4-05). */
export interface CrashNotice {
  gameName: string;
  reason: CrashReason;
  /** What happened, for the developer. */
  message: string;
}

const devMode = isDevMode(window.location.search, import.meta.env.DEV);

const CRASH_TEXT: Record<CrashReason, string> = {
  timeout: "did not start in time",
  unresponsive: "stopped responding",
  error: "ran into an error",
};

export function Home({
  session,
  crash,
  onBrowseGames,
  onSelectGame,
  onPlay,
}: {
  session: ConsoleRoom;
  crash: CrashNotice | null;
  onBrowseGames: () => void;
  onSelectGame: (id: string | null) => void;
  onPlay: (gameId: string) => void;
}) {
  const { created, room, loading, error, create } = session;

  const selectedGameId = new URLSearchParams(window.location.search).get("game");
  const selectedGame = selectedGameId ? (games.find((g) => g.id === selectedGameId) ?? null) : null;

  function handleFullscreen() {
    document.documentElement.requestFullscreen?.();
  }

  const players = room?.players ?? [];
  const hostId = room?.hostId ?? null;
  const blocked = selectedGame ? startBlockedReason(selectedGame, players.length) : null;

  return (
    <main
      style={{
        minHeight: "100vh",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        padding: "48px 24px",
        textAlign: "center",
      }}
    >
      <h1 style={{ margin: 0, lineHeight: 0 }}>
        <Logo height={56} />
      </h1>
      <p
        style={{
          fontSize: "var(--size-subtitle)",
          fontWeight: 500,
          color: "var(--byoc-mist-2)",
          marginTop: 24,
          maxWidth: 700,
        }}
      >
        Your living-room console, in your browser.
      </p>

      {!created && (
        <div style={{ marginTop: 64, display: "flex", gap: 16 }}>
          <button className="btn-primary" onClick={() => void create()} disabled={loading}>
            {loading ? "Creating…" : "Create a room"}
          </button>
          <button className="btn-primary" onClick={handleFullscreen}>
            Full screen
          </button>
          {error && (
            <p role="alert" style={{ marginTop: 24, color: "var(--byoc-error)", fontSize: 18 }}>
              {error}
            </p>
          )}
        </div>
      )}

      {created && (
        <section
          style={{
            marginTop: 64,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: 32,
            width: "100%",
            maxWidth: 1000,
          }}
        >
          {crash && (
            <div
              role="alert"
              className="card"
              style={{
                width: "100%",
                maxWidth: 720,
                padding: 24,
                textAlign: "left",
                border: "2px solid var(--byoc-error)",
              }}
            >
              <p style={{ margin: 0, fontWeight: 700 }}>
                {crash.gameName} {CRASH_TEXT[crash.reason]} and was stopped.
              </p>
              <p style={{ margin: "8px 0 0" }}>Everyone is still in the room: choose a game.</p>
              <details style={{ marginTop: 12, color: "var(--byoc-mist-2)", fontSize: 16 }}>
                <summary>Details for the developer</summary>
                <pre style={{ whiteSpace: "pre-wrap", marginTop: 8 }}>{crash.message}</pre>
              </details>
            </div>
          )}

          <div className="card" style={{ width: "100%" }}>
            <RoomCode code={created.code} />
          </div>

          <RoomQRCode joinPath={created.joinPath} />

          <p style={{ fontSize: 18, color: "var(--byoc-mist-2)" }}>
            Scan the QR code with your phone to join.
          </p>

          {selectedGame ? (
            <>
              <div
                className="card"
                style={{
                  width: "100%",
                  maxWidth: 640,
                  padding: 24,
                  display: "flex",
                  gap: 20,
                  alignItems: "center",
                }}
              >
                {selectedGame.preview && (
                  <img
                    src={selectedGame.preview}
                    alt=""
                    style={{
                      width: 120,
                      height: 120,
                      objectFit: "cover",
                      borderRadius: 12,
                      flexShrink: 0,
                    }}
                  />
                )}
                <div style={{ textAlign: "left", flex: 1 }}>
                  <h2 style={{ fontSize: 22, margin: 0 }}>{selectedGame.name}</h2>
                  <p style={{ color: "var(--byoc-mist-2)", margin: "8px 0" }}>
                    {selectedGame.description}
                  </p>
                  <GameFacts game={selectedGame} />
                </div>
              </div>
              <div style={{ display: "flex", gap: 12 }}>
                <button
                  className="btn-primary"
                  disabled={blocked !== null}
                  aria-describedby={blocked ? "start-blocked" : undefined}
                  onClick={() => onPlay(selectedGame.id)}
                >
                  Start game
                </button>
                <button className="btn-secondary" onClick={() => onSelectGame(null)}>
                  Change game
                </button>
              </div>
              {blocked && (
                <p id="start-blocked" style={{ color: "var(--byoc-mist-2)", margin: 0 }}>
                  {blocked}
                </p>
              )}
            </>
          ) : (
            <button className="btn-primary" onClick={onBrowseGames}>
              Browse games
            </button>
          )}

          <div style={{ width: "100%" }}>
            <h2
              style={{
                fontSize: 22,
                marginBottom: 20,
                color: "var(--byoc-lilac)",
                fontWeight: 500,
              }}
            >
              Players ({players.length}/{MAX_PLAYERS})
            </h2>
            <PlayersList players={players} hostId={hostId} />
          </div>

          {devMode && <DevPanel code={created.code} playerCount={players.length} />}
        </section>
      )}
    </main>
  );
}
