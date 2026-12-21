import { useEffect, useState } from "react";
import { JoinRoom, type JoinedPlayer } from "./pages/JoinRoom";
import { Waiting } from "./pages/Waiting";
import { GameLayout } from "./pages/GameLayout";
import { connectPlayer } from "./api/socket";
import { simulatedPlayer } from "./simulated";
import { EVENTS, type ControllerLayout } from "@byoc/protocol";
import { browserFeedbackDevice, playFeedback } from "@byoc/ui";

export function App() {
  const params = new URLSearchParams(window.location.search);
  const code = (params.get("room") ?? "").toUpperCase();
  const simulated = simulatedPlayer(params);
  // Kept here, not in JoinRoom: the player stays in the room when a game starts and stops.
  const [player, setPlayer] = useState<JoinedPlayer | null>(null);
  // The layout the game gave this player, or null: the waiting screen (ADR 0005 §5).
  const [layout, setLayout] = useState<ControllerLayout | null>(null);

  // Listen before joining: the server may send a layout as soon as the player is in the room.
  useEffect(() => {
    const s = connectPlayer();
    const onLayout = (next: ControllerLayout | null) => setLayout(next);
    // A vibration for this phone only (E7-06); the server already checked the pattern.
    const device = browserFeedbackDevice();
    const onFeedback = (feedback: { vibrate: number[] }) => playFeedback(feedback, device);
    s.on(EVENTS.CONTROLLER_LAYOUT, onLayout);
    s.on(EVENTS.CONTROLLER_FEEDBACK, onFeedback);
    return () => {
      s.off(EVENTS.CONTROLLER_LAYOUT, onLayout);
      s.off(EVENTS.CONTROLLER_FEEDBACK, onFeedback);
    };
  }, []);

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

  if (player && layout) {
    return <GameLayout layout={layout} />;
  }

  if (player) {
    return <Waiting player={player} />;
  }

  return <JoinRoom code={code} onJoined={setPlayer} autoJoin={simulated ?? undefined} />;
}
