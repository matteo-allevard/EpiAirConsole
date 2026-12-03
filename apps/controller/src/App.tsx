import { useEffect, useState } from "react";
import { JoinRoom } from "./pages/JoinRoom";
import { GameLayout } from "./pages/GameLayout";
import { connectPlayer } from "./api/socket";
import { EVENTS, type GameLayout as GameLayoutType } from "@byoc/protocol";

export function App() {
  const params = new URLSearchParams(window.location.search);
  const code = (params.get("room") ?? "").toUpperCase();
  const [joined, setJoined] = useState(false);
  const [gameLayout, setGameLayout] = useState<GameLayoutType | null>(null);

  useEffect(() => {
    if (!joined) return;
    const s = connectPlayer();
    const onStart = (layout: GameLayoutType) => setGameLayout(layout);
    const onStop = () => setGameLayout(null);
    s.on(EVENTS.GAME_STARTED, onStart);
    s.on(EVENTS.GAME_STOPPED, onStop);
    return () => {
      s.off(EVENTS.GAME_STARTED, onStart);
      s.off(EVENTS.GAME_STOPPED, onStop);
    };
  }, [joined]);

  if (!/^[A-Z2-9]{4}$/.test(code)) {
    return (
      <main style={{ padding: 32, textAlign: "center" }}>
        <h1>Invalid link</h1>
        <p style={{ color: "var(--byoc-mist-2)", marginTop: 12 }}>
          Scan the QR code from the console again.
        </p>
      </main>
    );
  }

  if (joined && gameLayout) {
    return <GameLayout layout={gameLayout} />;
  }

  return <JoinRoom code={code} onJoined={() => setJoined(true)} />;
}
