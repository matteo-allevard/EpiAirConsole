import { afterEach, describe, expect, it, vi } from "vitest";
import { toEnvelope, type GamePlayer } from "@byoc/protocol";
import { createWindowBridge, type BridgeWindow } from "./bridge";

const alice: GamePlayer = { id: "a", pseudo: "Alice", avatar: "🦊", isHost: true, connected: true };

function fakeWindow() {
  const target = new EventTarget();
  const parent = { postMessage: vi.fn() };
  const win = Object.assign(target, { parent }) as unknown as BridgeWindow;
  const receive = (data: unknown, source: unknown = parent) => {
    // Node's MessageEvent only accepts a MessagePort as source: set it afterwards.
    const event = new MessageEvent("message", { data });
    Object.defineProperty(event, "source", { value: source });
    target.dispatchEvent(event);
  };
  return { win, parent, receive };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("createWindowBridge", () => {
  it("sends each message to the parent window inside an envelope", () => {
    const { win, parent } = fakeWindow();
    createWindowBridge(win).send({ type: "hello", payload: { sdkVersion: "0.1.0" } });
    expect(parent.postMessage).toHaveBeenCalledWith(
      { byoc: 1, type: "hello", payload: { sdkVersion: "0.1.0" } },
      "*"
    );
  });

  it("passes on valid messages from the parent window", () => {
    const { win, receive } = fakeWindow();
    const handler = vi.fn();
    createWindowBridge(win).onMessage(handler);
    receive(toEnvelope({ type: "players", payload: { players: [alice] } }));
    expect(handler).toHaveBeenCalledWith({ type: "players", payload: { players: [alice] } });
  });

  it("ignores messages from any other window", () => {
    const { win, receive } = fakeWindow();
    const handler = vi.fn();
    createWindowBridge(win).onMessage(handler);
    receive(toEnvelope({ type: "players", payload: { players: [] } }), {});
    expect(handler).not.toHaveBeenCalled();
  });

  it("logs and ignores invalid messages from the parent window", () => {
    const { win, receive } = fakeWindow();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const handler = vi.fn();
    createWindowBridge(win).onMessage(handler);
    receive({ byoc: 1, type: "players", payload: { players: "nobody" } });
    expect(handler).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("payload.players must be an array"));
  });

  it("stops listening when asked", () => {
    const { win, receive } = fakeWindow();
    const handler = vi.fn();
    const stop = createWindowBridge(win).onMessage(handler);
    stop();
    receive(toEnvelope({ type: "players", payload: { players: [] } }));
    expect(handler).not.toHaveBeenCalled();
  });
});
