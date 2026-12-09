import { useState } from "react";
import { DevHarness } from "./dev/DevHarness";

export function App() {
  const [started, setStarted] = useState(false);

  async function start() {
    // Unlock AudioContext (browser gesture requirement)
    const ctx = new AudioContext();
    await ctx.resume();
    await ctx.close();
    setStarted(true);
  }

  if (!started) {
    return (
      <main className="landing">
        <h1>ECHO: The Food Chain</h1>
        <p>Asymmetric horror. Headphones strongly recommended.</p>
        <p className="landing-hint">
          3 simulated controllers below the map. Click one to focus its audio, then play.
        </p>
        <button className="btn-primary" onClick={start}>
          Start ECHO
        </button>
      </main>
    );
  }

  return <DevHarness />;
}
