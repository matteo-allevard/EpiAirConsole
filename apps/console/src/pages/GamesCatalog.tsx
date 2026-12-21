import { games, rejected } from "virtual:byoc-games";
import { GameFacts } from "../components/GameFacts";
import { startBlockedReason } from "../game-host/catalog";

export function GamesCatalog({
  onBack,
  onSelect,
  onPlay,
  selectedId,
  playerCount,
}: {
  onBack: () => void;
  /** Chooses the game and goes back to the lobby, to wait for the players. */
  onSelect: (gameId: string) => void;
  /** Starts the game now, in one click (E4-03). */
  onPlay: (gameId: string) => void;
  selectedId: string | null;
  /** Players in the console's room, or null when no room is open yet. */
  playerCount: number | null;
}) {
  return (
    <main style={{ padding: "32px 24px", maxWidth: 1100, margin: "0 auto" }}>
      <header style={{ display: "flex", alignItems: "center", gap: 16 }}>
        <button className="btn-secondary" onClick={onBack}>
          ← Back
        </button>
        <h1 style={{ fontSize: 28, margin: 0 }}>Games catalog</h1>
      </header>

      {games.length === 0 && (
        <p style={{ marginTop: 32, color: "var(--byoc-mist-2)" }}>
          No games found. Drop a game folder in <code>games/</code> with a valid{" "}
          <code>manifest.json</code>.
        </p>
      )}

      <ul
        style={{
          listStyle: "none",
          padding: 0,
          marginTop: 32,
          display: "grid",
          gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))",
          gap: 16,
        }}
      >
        {games.map((g) => {
          const isSelected = g.id === selectedId;
          const blocked =
            playerCount === null ? "Create a room first." : startBlockedReason(g, playerCount);
          const blockedId = `play-blocked-${g.id}`;
          return (
            <li
              key={g.id}
              className="card"
              style={{
                padding: 0,
                display: "flex",
                flexDirection: "column",
                overflow: "hidden",
                border: isSelected ? "2px solid var(--byoc-sun)" : "2px solid transparent",
              }}
            >
              {g.preview ? (
                <img
                  src={g.preview}
                  alt=""
                  style={{
                    width: "100%",
                    aspectRatio: "1 / 1",
                    objectFit: "cover",
                    display: "block",
                    background: "var(--byoc-night-2)",
                  }}
                />
              ) : (
                <div
                  style={{
                    width: "100%",
                    aspectRatio: "1 / 1",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    background: "var(--byoc-night-2)",
                    color: "var(--byoc-sun)",
                    fontSize: 24,
                    fontWeight: 700,
                    textAlign: "center",
                    padding: 16,
                  }}
                >
                  {g.name}
                </div>
              )}

              <div style={{ padding: 16, display: "flex", flexDirection: "column", gap: 8 }}>
                <h2 style={{ fontSize: 18, margin: 0 }}>{g.name}</h2>
                <p style={{ color: "var(--byoc-mist-2)", fontSize: 13, margin: 0 }}>
                  {g.description}
                </p>
                <GameFacts game={g} />
                <div style={{ display: "flex", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
                  <button
                    className="btn-primary"
                    disabled={blocked !== null}
                    aria-describedby={blocked ? blockedId : undefined}
                    onClick={() => onPlay(g.id)}
                  >
                    Play<span className="visually-hidden"> {g.name}</span>
                  </button>
                  <button
                    className="btn-secondary"
                    aria-pressed={isSelected}
                    onClick={() => onSelect(g.id)}
                  >
                    {isSelected ? "Selected" : "Select"}
                    <span className="visually-hidden"> {g.name}</span>
                  </button>
                </div>
                {blocked && (
                  <p
                    id={blockedId}
                    style={{ margin: 0, fontSize: 16, color: "var(--byoc-mist-2)" }}
                  >
                    {blocked}
                  </p>
                )}
              </div>
            </li>
          );
        })}
      </ul>

      {rejected.length > 0 && (
        <section style={{ marginTop: 48 }}>
          <h2 style={{ fontSize: 20, color: "var(--byoc-error)" }}>
            ⚠ Invalid games ({rejected.length})
          </h2>
          {rejected.map(({ folder, errors }) => (
            <div key={folder} className="card" style={{ padding: 16, marginTop: 12 }}>
              <code style={{ fontSize: 13 }}>games/{folder}</code>
              <ul
                style={{ marginTop: 8, paddingLeft: 20, fontSize: 13, color: "var(--byoc-mist-2)" }}
              >
                {errors.map((e) => (
                  <li key={e}>{e}</li>
                ))}
              </ul>
            </div>
          ))}
        </section>
      )}
    </main>
  );
}
