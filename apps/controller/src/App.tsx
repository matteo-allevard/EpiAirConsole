import { useEffect, useState } from "react";
import { JoinRoom, type JoinedPlayer } from "./pages/JoinRoom";
import { Waiting } from "./pages/Waiting";
import { GameLayout } from "./pages/GameLayout";
import { connectPlayer } from "./api/socket";
import { simulatedPlayer } from "./simulated";
import { EVENTS, type Room } from "@byoc/protocol";

type RunningGame = NonNullable<Room["game"]>;

export function App() {
  const params = new URLSearchParams(window.location.search);
  const code = (params.get("room") ?? "").toUpperCase();
  const simulated = simulatedPlayer(params);
  // Kept here, not in JoinRoom: the player stays in the room when a game starts and stops.
  const [player, setPlayer] = useState<JoinedPlayer | null>(null);
  const joined = player !== null;
  const [game, setGame] = useState<RunningGame | null>(null);

  useEffect(() => {
    if (!joined) return;
    const s = connectPlayer();
    const onStart = (started: RunningGame) => setGame(started);
    const onStop = () => setGame(null);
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

  if (player && game) {
    return <GameLayout layout={game.layout} />;
  }

  if (player) {
    return <Waiting player={player} />;
  }

  return <JoinRoom code={code} onJoined={setPlayer} autoJoin={simulated ?? undefined} />;
}
