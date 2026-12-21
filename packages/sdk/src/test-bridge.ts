import type {
  ConsoleToGameMessage,
  GamePlayer,
  GameToConsoleMessage,
  PlayerInput,
} from "@byoc/protocol";
import type { Bridge } from "./bridge";

/** In-memory bridge for the SDK's own tests: records what the game sends, lets the test play the console. */
export function createTestBridge() {
  const sent: GameToConsoleMessage[] = [];
  const handlers = new Set<(message: ConsoleToGameMessage) => void>();

  const bridge: Bridge = {
    send: (message) => {
      sent.push(message);
    },
    onMessage: (handler) => {
      handlers.add(handler);
      return () => handlers.delete(handler);
    },
  };

  const deliver = (message: ConsoleToGameMessage) => {
    for (const handler of handlers) handler(message);
  };

  return {
    bridge,
    sent,
    listeners: () => handlers.size,
    welcome: (players: GamePlayer[]) => deliver({ type: "welcome", payload: { players } }),
    players: (players: GamePlayer[]) => deliver({ type: "players", payload: { players } }),
    input: (input: PlayerInput) => deliver({ type: "input", payload: input }),
    start: () => deliver({ type: "start", payload: {} }),
    pause: () => deliver({ type: "pause", payload: {} }),
    resume: () => deliver({ type: "resume", payload: {} }),
    heartbeat: (seq: number) => deliver({ type: "heartbeat", payload: { seq } }),
  };
}
