import { useEffect, useMemo, useRef, useState } from "react";
import { GameFrame } from "./GameFrame";
import type { Achievement, GameCrash, GameOutcome } from "./GameHost";
import { onPlayerInput, setController, setFeedback, setGameStatus } from "../api/socket";
import type { GameCatalogEntry } from "virtual:byoc-games";
import type { GamePlayer, Player, PlayerInputEvent } from "@byoc/protocol";

/** How long an achievement stays on screen. */
const ACHIEVEMENT_TOAST_MS = 6000;

interface Toast extends Achievement {
  key: number;
}

export function GamePlay({
  game,
  players,
  hostId,
  onStop,
  onEnd,
  onCrash,
}: {
  game: GameCatalogEntry;
  players: readonly Player[];
  hostId: string | null;
  /** The host stops the game. */
  onStop: () => void;
  /** The game called `end()`, with every achievement unlocked during the game. */
  onEnd: (outcome: GameOutcome, achievements: Achievement[]) => void;
  /** The platform unloaded the game (E7-07). */
  onCrash: (crash: GameCrash) => void;
}) {
  // The room's Player ({id, pseudo, avatar}) is not the SDK's GamePlayer (which also
  // needs isHost and connected). Derive the missing fields here, at the boundary.
  // Memoized: a new list sends the game a `players` message.
  const gamePlayers: readonly GamePlayer[] = useMemo(
    () =>
      players.map((p) => ({
        id: p.id,
        pseudo: p.pseudo,
        avatar: p.avatar,
        isHost: p.id === hostId,
        connected: true, // the server does not track "connected" yet (E3-04)
      })),
    [players, hostId]
  );

  const [paused, setPaused] = useState(false);
  const [turn, setTurn] = useState<string[]>([]);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const achievements = useRef<Achievement[]>([]);
  const nextToast = useRef(0);

  // The phones show the pause and the turn too.
  useEffect(() => {
    setGameStatus({ paused, turn });
  }, [paused, turn]);

  function showAchievement(achievement: Achievement) {
    achievements.current.push(achievement);
    const key = nextToast.current++;
    setToasts((current) => [...current, { ...achievement, key }]);
    setTimeout(
      () => setToasts((current) => current.filter((toast) => toast.key !== key)),
      ACHIEVEMENT_TOAST_MS
    );
  }

  const byId = (id: string) => players.find((player) => player.id === id);
  const turnNames = turn
    .map(byId)
    .filter((player): player is Player => player !== undefined)
    .map((player) => player.pseudo);

  return (
    <main style={{ height: "100vh", display: "flex", flexDirection: "column" }}>
      <div style={{ flex: 1, position: "relative" }}>
        <GameFrame
          game={game}
          players={gamePlayers}
          paused={paused}
          onSetController={({ playerIds, layout }) => {
            void setController(playerIds, layout);
          }}
          onFeedback={({ playerIds, feedback }) => {
            void setFeedback(playerIds, feedback);
          }}
          subscribeToInputs={(listener) =>
            onPlayerInput((input: PlayerInputEvent) => listener(input))
          }
          onTurn={setTurn}
          onAchievement={showAchievement}
          onEnd={(outcome) => onEnd(outcome, [...achievements.current])}
          onCrash={onCrash}
        />

        {paused && (
          <div
            style={{
              position: "absolute",
              inset: 0,
              display: "grid",
              placeItems: "center",
              background: "rgba(27, 21, 48, 0.9)",
            }}
          >
            <p style={{ fontSize: "var(--size-title)", fontWeight: 800 }}>Game paused</p>
          </div>
        )}

        <ul
          role="status"
          aria-label="Achievements"
          style={{
            position: "absolute",
            top: 16,
            right: 16,
            listStyle: "none",
            margin: 0,
            padding: 0,
            display: "grid",
            gap: 8,
          }}
        >
          {toasts.map((toast) => {
            const player = byId(toast.playerId);
            return (
              <li key={toast.key} className="card" style={{ padding: "12px 16px" }}>
                <span aria-hidden="true">🏆 </span>
                <strong>{player?.pseudo ?? "A player"}</strong> unlocked{" "}
                <strong style={{ color: "var(--byoc-sun)" }}>{toast.title}</strong>
              </li>
            );
          })}
        </ul>
      </div>

      <div
        style={{
          padding: 12,
          display: "flex",
          alignItems: "center",
          gap: 12,
          background: "var(--byoc-night-2)",
        }}
      >
        <p role="status" style={{ flex: 1, margin: 0, color: "var(--byoc-mist)" }}>
          {paused ? "Paused" : turnNames.length > 0 ? `Turn: ${turnNames.join(", ")}` : ""}
        </p>
        <button className="btn-secondary" onClick={() => setPaused((value) => !value)}>
          {paused ? "Resume" : "Pause"}
        </button>
        <button className="btn-secondary" onClick={onStop}>
          Stop game
        </button>
      </div>
    </main>
  );
}
