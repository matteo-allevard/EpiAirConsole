/** Shown instead of the controller while the host pauses the game (E7-05). */
export function Paused() {
  return (
    <main style={{ padding: 32, textAlign: "center" }}>
      <h1 style={{ fontSize: 28 }}>Game paused</h1>
      <p role="status" style={{ color: "var(--byoc-mist-2)", marginTop: 16 }}>
        The host paused the game. Your controller comes back when it resumes.
      </p>
    </main>
  );
}
