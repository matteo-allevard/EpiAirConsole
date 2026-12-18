import { useEffect, useRef } from "react";
import type {
  ControllerLayout,
  FeedbackSpec,
  GameManifest,
  GamePlayer,
  PlayerInputEvent,
} from "@byoc/protocol";
import { entryUrlOf, sandboxOf } from "./catalog";
import { GameHost } from "./GameHost";

interface GameFrameProps {
  /** The game to run, from the catalog. */
  game: GameManifest;
  players: readonly GamePlayer[];
  onReady?: (info: { sdkVersion: string }) => void;
  /** The game gives a layout to some players: send it to the server. */
  onSetController?: (request: { playerIds: string[]; layout: ControllerLayout }) => void;
  /** The game asks some players' phones to play a sound / vibrate: forward to the server. */
  onFeedback?: (request: { playerIds: string[]; feedback: FeedbackSpec }) => void;
  /**
   * Where the players' inputs come from, such as `onPlayerInput` of `api/socket.ts`.
   * Returns a function that stops it.
   */
  subscribeToInputs?: (listener: (input: PlayerInputEvent) => void) => () => void;
}

/** Runs a game in a sandboxed iframe and keeps it informed of the players (ADR 0002, ADR 0005). */
export function GameFrame({
  game,
  players,
  onReady,
  onSetController,
  onFeedback,
  subscribeToInputs,
}: GameFrameProps) {
  const gameId = game.id;
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const hostRef = useRef<GameHost | null>(null);
  // Read through refs, so that new props do not restart the host and reload the game.
  const playersRef = useRef(players);
  const onReadyRef = useRef(onReady);
  const onSetControllerRef = useRef(onSetController);
  const onFeedbackRef = useRef(onFeedback);
  playersRef.current = players;
  onReadyRef.current = onReady;
  onSetControllerRef.current = onSetController;
  onFeedbackRef.current = onFeedback;

  useEffect(() => {
    const host = new GameHost({
      hostWindow: window,
      getGameWindow: () => iframeRef.current?.contentWindow ?? null,
      players: playersRef.current,
      onReady: (info) => onReadyRef.current?.(info),
      onInvalidMessage: (error, data) =>
        console.warn(`[game-host] Rejected a message from "${gameId}": ${error}`, data),
      onSetController: (request) => onSetControllerRef.current?.(request),
      onFeedback: (request) => onFeedbackRef.current?.(request),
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

  useEffect(
    () =>
      // The game names the component `component` (ADR 0005 §6); the latency stamp stays here.
      subscribeToInputs?.(({ playerId, componentId, value }) =>
        hostRef.current?.sendInput({ playerId, component: componentId, value })
      ),
    [subscribeToInputs]
  );

  return (
    <iframe
      ref={iframeRef}
      title={game.name}
      src={entryUrlOf(game)}
      // Never allow-same-origin: the game cannot reach the console's storage, cookies or DOM.
      // The manifest may only add the permissions of IFRAME_PERMISSIONS.
      sandbox={sandboxOf(game)}
      style={{ width: "100%", height: "100%", border: "none", display: "block" }}
    />
  );
}
