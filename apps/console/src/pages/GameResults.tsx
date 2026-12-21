import { useEffect, useRef } from "react";
import type { Player, Scores } from "@byoc/protocol";
import type { Achievement } from "../game-host/GameHost";

/** A finished game, as the end screen shows it (E4-04). */
export interface FinishedGame {
  gameId: string;
  gameName: string;
  /** The players when the game ended, so that a player who left since keeps their name. */
  players: readonly Player[];
  /** Player ids, the winner first. */
  ranking: readonly string[];
  scores: Scores;
  achievements: readonly Achievement[];
}

const MEDALS = ["🥇", "🥈", "🥉"];

function ordinal(rank: number): string {
  const tens = rank % 100;
  if (tens >= 11 && tens <= 13) return `${rank}th`;
  return `${rank}${["th", "st", "nd", "rd"][rank % 10] ?? "th"}`;
}

/**
 * The end screen: the ranking, the scores and the achievements, then play again or choose
 * another game. The players stay in the room: nobody reconnects.
 */
export function GameResults({
  game,
  replayBlockedReason,
  onReplay,
  onChangeGame,
  onLobby,
}: {
  game: FinishedGame;
  /** Why the same game cannot start again now (not enough players, too many), or null. */
  replayBlockedReason: string | null;
  onReplay: () => void;
  onChangeGame: () => void;
  onLobby: () => void;
}) {
  const titleRef = useRef<HTMLHeadingElement>(null);
  // The screen changes under the host's feet: move the focus to its title.
  useEffect(() => titleRef.current?.focus(), []);

  const byId = new Map(game.players.map((player) => [player.id, player]));
  const ranked = game.ranking.filter((id) => byId.has(id));
  const unranked = game.players.filter((player) => !game.ranking.includes(player.id));
  const hasScores = Object.keys(game.scores).length > 0;
  const scoreOf = (id: string) => {
    const score = game.scores[id];
    if (score === undefined) return "";
    return `${score} ${Math.abs(score) === 1 ? "point" : "points"}`;
  };

  return (
    <main
      style={{
        minHeight: "100vh",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        padding: "48px 24px",
        gap: 32,
      }}
    >
      <header style={{ textAlign: "center" }}>
        <h1 ref={titleRef} tabIndex={-1} style={{ margin: 0 }}>
          Results
        </h1>
        <p style={{ color: "var(--byoc-mist-2)", marginTop: 8 }}>{game.gameName}</p>
      </header>

      {ranked.length > 0 ? (
        <ol
          aria-label="Ranking"
          style={{
            listStyle: "none",
            padding: 0,
            margin: 0,
            width: "100%",
            maxWidth: 720,
            display: "grid",
            gap: 12,
          }}
        >
          {ranked.map((id, index) => {
            const player = byId.get(id)!;
            return (
              <li
                key={id}
                className="card"
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 20,
                  padding: "16px 24px",
                  border: index === 0 ? "2px solid var(--byoc-sun)" : "2px solid transparent",
                }}
              >
                <span style={{ minWidth: 72, fontWeight: 800, color: "var(--byoc-sun)" }}>
                  <span aria-hidden="true">{MEDALS[index] ?? ""} </span>
                  {ordinal(index + 1)}
                </span>
                <span aria-hidden="true" style={{ fontSize: 36 }}>
                  {player.avatar}
                </span>
                <span style={{ flex: 1, fontWeight: 700 }}>{player.pseudo}</span>
                {hasScores && (
                  <span style={{ fontFamily: "var(--byoc-font-mono)" }}>{scoreOf(id)}</span>
                )}
              </li>
            );
          })}
        </ol>
      ) : (
        <p style={{ color: "var(--byoc-mist-2)" }}>The game did not rank the players.</p>
      )}

      {unranked.length > 0 && ranked.length > 0 && (
        <p style={{ color: "var(--byoc-mist-2)", margin: 0 }}>
          Not ranked: {unranked.map((player) => player.pseudo).join(", ")}
        </p>
      )}

      {game.achievements.length > 0 && (
        <section aria-labelledby="achievements-title" style={{ width: "100%", maxWidth: 720 }}>
          <h2 id="achievements-title" style={{ fontSize: "var(--size-body)" }}>
            Achievements
          </h2>
          <ul style={{ marginTop: 8, paddingLeft: 24 }}>
            {game.achievements.map((achievement, index) => (
              <li key={`${achievement.playerId}-${achievement.id}-${index}`}>
                {byId.get(achievement.playerId)?.pseudo ?? "A player"}:{" "}
                <strong>{achievement.title}</strong>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div style={{ display: "flex", flexWrap: "wrap", gap: 16, justifyContent: "center" }}>
        <button
          className="btn-primary"
          onClick={onReplay}
          disabled={replayBlockedReason !== null}
          aria-describedby={replayBlockedReason ? "replay-blocked" : undefined}
        >
          Play again
        </button>
        <button className="btn-secondary" onClick={onChangeGame}>
          Change game
        </button>
        <button className="btn-secondary" onClick={onLobby}>
          Back to the lobby
        </button>
      </div>
      {replayBlockedReason && (
        <p id="replay-blocked" style={{ color: "var(--byoc-mist-2)", margin: 0 }}>
          {replayBlockedReason}
        </p>
      )}
    </main>
  );
}
