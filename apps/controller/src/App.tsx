import { useEffect, useState } from "react";
import { JoinRoom, type JoinedPlayer } from "./pages/JoinRoom";
import { Waiting } from "./pages/Waiting";
import { Paused } from "./pages/Paused";
import { GameLayout } from "./pages/GameLayout";
import { connectPlayer } from "./api/socket";
import { getControllerAudio } from "./audio";
import { simulatedPlayer } from "./simulated";
import { showVibrationCue } from "@byoc/ui";
import {
  EVENTS,
  type ControllerLayout,
  type FeedbackSpec,
  type PlayerGameOver,
  type PlayerStatus,
} from "@byoc/protocol";

/** The brand's "your turn" vibration (docs/brand/README.md, controller vibrations). */
const YOUR_TURN_VIBRATION = [20, 80, 20];
const NO_STATUS: PlayerStatus = { paused: false, yourTurn: false };

export function App() {
  const params = new URLSearchParams(window.location.search);
  const code = (params.get("room") ?? "").toUpperCase();
  const simulated = simulatedPlayer(params);
  // Kept here, not in JoinRoom: the player stays in the room when a game starts and stops.
  const [player, setPlayer] = useState<JoinedPlayer | null>(null);
  // The layout the game gave this player, or null: the waiting screen (ADR 0005 §5).
  const [layout, setLayout] = useState<ControllerLayout | null>(null);
  // Pause and turn of the running game, and how the last game ended (E7-05, E4-04, E4-05).
  const [status, setStatus] = useState<PlayerStatus>(NO_STATUS);
  const [gameOver, setGameOver] = useState<PlayerGameOver | null>(null);

  // Listen before joining: the server may send a layout as soon as the player is in the room.
  useEffect(() => {
    const s = connectPlayer();
    const onLayout = (next: ControllerLayout | null) => {
      setLayout(next);
      // A new game gives a layout: the result of the last one is old news.
      if (next) setGameOver(null);
    };
    const onStatus = (next: PlayerStatus) => setStatus(next);
    const onGameOver = (next: PlayerGameOver) => {
      setGameOver(next);
      setStatus(NO_STATUS);
    };
    s.on(EVENTS.CONTROLLER_LAYOUT, onLayout);
    s.on(EVENTS.PLAYER_STATUS, onStatus);
    s.on(EVENTS.PLAYER_GAME_OVER, onGameOver);
    return () => {
      s.off(EVENTS.CONTROLLER_LAYOUT, onLayout);
      s.off(EVENTS.PLAYER_STATUS, onStatus);
      s.off(EVENTS.PLAYER_GAME_OVER, onGameOver);
    };
  }, []);

  // The phone vibrates when the player's turn comes, as well as showing it.
  useEffect(() => {
    if (status.yourTurn && !status.paused) getControllerAudio().vibrate(YOUR_TURN_VIBRATION);
  }, [status.yourTurn, status.paused]);

  // Audio + vibration for this phone only: the server sends each player their own (E7-06).
  useEffect(() => {
    const s = connectPlayer();
    const audio = getControllerAudio();
    const onFeedback = (fb: FeedbackSpec) => {
      if (fb.sound) audio.playSound(fb.sound);
      if (fb.vibrate) {
        audio.vibrate(fb.vibrate);
        // Also a yellow frame: the only cue on iPhone, which cannot vibrate from a web page (E7-06).
        showVibrationCue(fb.vibrate);
      }
      if (fb.qte) {
        if (fb.qte.state === "start") audio.startQte();
        else if (fb.qte.state === "update") audio.updateQte(fb.qte.hotness ?? 0);
        else audio.stopQte();
      }
    };
    s.on(EVENTS.PLAYER_FEEDBACK, onFeedback);
    return () => {
      s.off(EVENTS.PLAYER_FEEDBACK, onFeedback);
      audio.stopQte();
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

  if (player && layout && status.paused) {
    return <Paused />;
  }

  if (player && layout) {
    return (
      <>
        {status.yourTurn && (
          <p
            role="status"
            style={{
              margin: 0,
              padding: "12px 16px",
              textAlign: "center",
              fontWeight: 700,
              background: "var(--byoc-sun)",
              color: "var(--byoc-night)",
            }}
          >
            Your turn
          </p>
        )}
        <GameLayout layout={layout} />
      </>
    );
  }

  if (player) {
    return <Waiting player={player} gameOver={gameOver} />;
  }

  return <JoinRoom code={code} onJoined={setPlayer} autoJoin={simulated ?? undefined} />;
}
