import { games, rejected } from "virtual:byoc-games";

export function GamesCatalog({
  onBack,
  onSelect,
  selectedId,
}: {
  onBack: () => void;
  onSelect: (gameId: string) => void;
  selectedId: string | null;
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
                <div style={{ display: "flex", gap: 8, fontSize: 12, color: "var(--byoc-mist-2)" }}>
                  <span>
                    {g.players.min}–{g.players.max} players
                  </span>
                  <span>·</span>
                  <span>{g.durationMinutes} min</span>
                </div>
                <button
                  className="btn-primary"
                  style={{ marginTop: 8 }}
                  onClick={() => onSelect(g.id)}
                >
                  {isSelected ? "Selected" : "Select"}
                </button>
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
