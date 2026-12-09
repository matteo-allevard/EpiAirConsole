import { useEffect, useState } from "react";
import { createRoom } from "../api/rooms";
import { subscribeToRoom, onRoomState, startDemoGame, stopGame } from "../api/socket";
import { Logo } from "../components/Logo";
import { RoomCode } from "../components/RoomCode";
import { RoomQRCode } from "../components/RoomQRCode";
import { PlayersList } from "../components/PlayersList";
import { DevPanel } from "../dev/DevPanel";
import { isDevMode } from "../dev/simulator";
import { MAX_PLAYERS, type CreateRoomResponse, type Room } from "@byoc/protocol";

const devMode = isDevMode(window.location.search, import.meta.env.DEV);

export function Home() {
  const [created, setCreated] = useState<CreateRoomResponse | null>(null);
  const [room, setRoom] = useState<Room | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!created) return;
    subscribeToRoom(created.code)
      .then(setRoom)
      .catch((e) => setError(e.message));
    const off = onRoomState(setRoom);
    return off;
  }, [created]);

  async function handleCreate() {
    setLoading(true);
    setError(null);
    try {
      setCreated(await createRoom());
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unknown error");
    } finally {
      setLoading(false);
    }
  }

  function handleFullscreen() {
    document.documentElement.requestFullscreen?.();
  }

  const players = room?.players ?? [];
  const hostId = room?.hostId ?? null;
  const gameRunning = !!room?.game;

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
      {/* The logo is the page title: one heading, read "BYOC" by screen readers. */}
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
          <button className="btn-primary" onClick={handleCreate} disabled={loading}>
            {loading ? "Creating…" : "Create a room"}
          </button>
          <button className="btn-primary" onClick={handleFullscreen}>
            Full screen
          </button>
          {error && (
            <p
              role="alert"
              style={{
                marginTop: 24,
                color: "var(--byoc-error)",
                fontSize: 18,
              }}
            >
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
          <div className="card" style={{ width: "100%" }}>
            <RoomCode code={created.code} />
          </div>

          <RoomQRCode joinPath={created.joinPath} />

          <p style={{ fontSize: 18, color: "var(--byoc-mist-2)" }}>
            Scan the QR code with your phone to join.
          </p>

          <div style={{ display: "flex", gap: 16 }}>
            <button className="btn-primary" onClick={handleFullscreen}>
              Full screen
            </button>
            {!gameRunning ? (
              <button className="btn-primary" onClick={() => startDemoGame(created.code)}>
                Start demo game
              </button>
            ) : (
              <button className="btn-primary" onClick={() => stopGame(created.code)}>
                Stop demo game
              </button>
            )}
          </div>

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
