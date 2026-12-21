import type { GameManifest } from "@byoc/protocol";
import { ACCESSIBILITY_LABELS, REQUIREMENT_LABELS } from "../game-host/catalog";

/** What the catalog shows about a game, read from its manifest (E4-03, ADR 0005 §4). */
export function GameFacts({
  game,
}: {
  game: Pick<GameManifest, "players" | "durationMinutes" | "requires" | "accessibility">;
}) {
  const { min, max } = game.players;
  const facts: [string, string][] = [
    ["Players", min === max ? `${min}` : `${min} to ${max}`],
    ["Duration", `${game.durationMinutes} min`],
  ];
  if (game.requires.length > 0) {
    facts.push(["Needs", game.requires.map((id) => REQUIREMENT_LABELS[id]).join(", ")]);
  }
  if (game.accessibility.length > 0) {
    facts.push([
      "Accessibility",
      game.accessibility.map((id) => ACCESSIBILITY_LABELS[id]).join(", "),
    ]);
  }

  return (
    <dl
      style={{
        display: "grid",
        gridTemplateColumns: "auto 1fr",
        gap: "4px 12px",
        margin: 0,
        fontSize: 16,
        textAlign: "left",
      }}
    >
      {facts.map(([term, value]) => (
        <div key={term} style={{ display: "contents" }}>
          <dt style={{ color: "var(--byoc-mist-2)" }}>{term}</dt>
          <dd style={{ margin: 0 }}>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
