import { useEffect, useRef } from "react";
import type { GamePlayer } from "@byoc/protocol";
import { GameHost } from "./GameHost";

interface GameFrameProps {
  /** Folder name of the game under `games/`. */
  gameId: string;
  /** Accessible name of the iframe, usually the game's name. */
  title: string;
  players: readonly GamePlayer[];
  onReady?: (info: { sdkVersion: string }) => void;
}

/** Runs a game in a sandboxed iframe and keeps it informed of the players (ADR 0002, ADR 0005). */
export function GameFrame({ gameId, title, players, onReady }: GameFrameProps) {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const hostRef = useRef<GameHost | null>(null);
  // Read through refs, so that new props do not restart the host and reload the game.
  const playersRef = useRef(players);
  const onReadyRef = useRef(onReady);
  playersRef.current = players;
  onReadyRef.current = onReady;

  useEffect(() => {
    const host = new GameHost({
      hostWindow: window,
      getGameWindow: () => iframeRef.current?.contentWindow ?? null,
      players: playersRef.current,
      onReady: (info) => onReadyRef.current?.(info),
      onInvalidMessage: (error, data) =>
        console.warn(`[game-host] Rejected a message from "${gameId}": ${error}`, data),
    });
    hostRef.current = host;
    host.start();
    return () => {
      host.stop();
      hostRef.current = null;
    };
  }, [gameId]);

  useEffect(() => {
    hostRef.current?.setPlayers(players);
  }, [players]);

  return (
    <iframe
      ref={iframeRef}
      title={title}
      src={`/games/${encodeURIComponent(gameId)}/index.html`}
      // No allow-same-origin: the game cannot reach the console's storage, cookies or DOM.
      sandbox="allow-scripts"
      style={{ width: "100%", height: "100%", border: "none", display: "block" }}
    />
  );
}
