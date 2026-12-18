import { useEffect, useState } from "react";
import { createRoom } from "../api/rooms";
import { subscribeToRoom, onRoomState, startGame, stopGame } from "../api/socket";
import { Logo } from "../components/Logo";
import { RoomCode } from "../components/RoomCode";
import { RoomQRCode } from "../components/RoomQRCode";
import { PlayersList } from "../components/PlayersList";
import { GamePlay } from "../game-host/GamePlay";
import { games, type GameCatalogEntry } from "virtual:byoc-games";
import { MAX_PLAYERS, type CreateRoomResponse, type Room } from "@byoc/protocol";

const ROOM_STORAGE_KEY = "byoc:console:room";

function readStoredRoom(): CreateRoomResponse | null {
  try {
    const raw = sessionStorage.getItem(ROOM_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CreateRoomResponse>;
    if (typeof parsed?.code === "string" && typeof parsed?.joinPath === "string") {
      return { code: parsed.code, joinPath: parsed.joinPath };
    }
    return null;
  } catch {
    return null;
  }
}

function writeStoredRoom(room: CreateRoomResponse): void {
  try {
    sessionStorage.setItem(ROOM_STORAGE_KEY, JSON.stringify(room));
  } catch {
    /* quota or private mode — non-critical */
  }
}

function clearStoredRoom(): void {
  try {
    sessionStorage.removeItem(ROOM_STORAGE_KEY);
  } catch {
    /* ignore */
  }
}

export function Home({
  onBrowseGames,
  onSelectGame,
}: {
  onBrowseGames: () => void;
  onSelectGame: (id: string | null) => void;
}) {
  const [created, setCreated] = useState<CreateRoomResponse | null>(readStoredRoom);
  const [room, setRoom] = useState<Room | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedGameId = new URLSearchParams(window.location.search).get("game");
  const selectedGame = selectedGameId ? (games.find((g) => g.id === selectedGameId) ?? null) : null;

  useEffect(() => {
    if (!created) return;
    subscribeToRoom(created.code)
      .then(setRoom)
      .catch((e) => {
        clearStoredRoom();
        setCreated(null);
        setRoom(null);
        setError(e instanceof Error ? e.message : "Room unavailable");
      });
    return onRoomState(setRoom);
  }, [created]);

  async function handleCreate() {
    setLoading(true);
    setError(null);
    try {
      const response = await createRoom();
      writeStoredRoom(response);
      setCreated(response);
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

  const runningGameId = room?.game?.name;
  const runningGame: GameCatalogEntry | null = runningGameId
    ? (games.find((g) => g.id === runningGameId) ?? null)
    : null;

  if (created && runningGame) {
    return (
      <GamePlay
        game={runningGame}
        players={players}
        hostId={hostId}
        onEnd={() => stopGame(created.code)}
      />
    );
  }

  const canStart =
    !!selectedGame &&
    players.length >= selectedGame.players.min &&
    players.length <= selectedGame.players.max;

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
          <button className="btn-primary" onClick={handleCreate} disabled={loading}>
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
                  <p style={{ fontSize: 13, color: "var(--byoc-mist-2)", margin: 0 }}>
                    {selectedGame.players.min}–{selectedGame.players.max} players ·{" "}
                    {selectedGame.durationMinutes} min
                  </p>
                </div>
              </div>
              <div style={{ display: "flex", gap: 12 }}>
                <button
                  className="btn-primary"
                  disabled={!canStart}
                  onClick={() => startGame(created.code, selectedGame.id)}
                  title={
                    canStart
                      ? undefined
                      : `Need ${selectedGame.players.min}–${selectedGame.players.max} players`
                  }
                >
                  Start game
                </button>
                <button className="btn-secondary" onClick={() => onSelectGame(null)}>
                  Change game
                </button>
              </div>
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
        </section>
      )}
    </main>
  );
}
