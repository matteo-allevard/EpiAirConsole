import {
  parseConsoleMessage,
  toEnvelope,
  type ConsoleToGameMessage,
  type GameToConsoleMessage,
} from "@byoc/protocol";

/**
 * The only way the SDK talks to the platform (ADR 0005 §2).
 * In production it wraps postMessage; tests and the developer mode inject their own.
 */
export interface Bridge {
  send(message: GameToConsoleMessage): void;
  /** Calls `handler` for each valid console message. Returns a function that stops listening. */
  onMessage(handler: (message: ConsoleToGameMessage) => void): () => void;
}

/** The parts of `window` the bridge uses, so that tests can pass a fake one. */
export type BridgeWindow = Pick<Window, "addEventListener" | "removeEventListener"> & {
  parent: Pick<Window, "postMessage">;
};

/**
 * Bridge between a game in its iframe and the console around it.
 * Only messages coming from the parent window are read; invalid ones are logged and ignored.
 */
export function createWindowBridge(win: BridgeWindow = window): Bridge {
  return {
    send(message) {
      // The console origin is unknown from inside the sandbox, and these messages hold no secret.
      win.parent.postMessage(toEnvelope(message), "*");
    },
    onMessage(handler) {
      const listener = (event: MessageEvent) => {
        if (event.source !== win.parent) return;
        const result = parseConsoleMessage(event.data);
        if (result.ok) handler(result.message);
        else console.warn(`[byoc/sdk] Ignored a message from the console: ${result.error}`);
      };
      win.addEventListener("message", listener);
      return () => win.removeEventListener("message", listener);
    },
  };
}
