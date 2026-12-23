import { describe, expect, it } from "vitest";
import {
  MAX_LATENCY_SAMPLES,
  MAX_LOG_ENTRIES,
  addSample,
  describeFeedback,
  isDevMode,
  nextFreeIndex,
  latencyStats,
  pushLog,
  simulatorUrl,
  summarize,
  type LogEntry,
} from "./simulator";

describe("isDevMode", () => {
  it("is on in development builds", () => {
    expect(isDevMode("", true)).toBe(true);
  });

  it("is on online with ?dev, off otherwise", () => {
    expect(isDevMode("?dev", false)).toBe(true);
    expect(isDevMode("?dev=1&x=2", false)).toBe(true);
    expect(isDevMode("?x=2", false)).toBe(false);
  });
});

describe("nextFreeIndex", () => {
  it("starts at 1 and reuses the number of a removed bot", () => {
    expect(nextFreeIndex([])).toBe(1);
    expect(nextFreeIndex([1, 2, 3])).toBe(4);
    expect(nextFreeIndex([1, 3])).toBe(2);
  });
});

describe("simulatorUrl", () => {
  it("points to the controller with the room code and the simulator index", () => {
    expect(simulatorUrl("http://localhost:5174/", "ABCD", 3)).toBe(
      "http://localhost:5174/controller?room=ABCD&sim=3"
    );
  });
});

describe("latencyStats", () => {
  it("has no values without samples", () => {
    expect(latencyStats([])).toEqual({ last: null, average: null, max: null, onTarget: null });
  });

  it("computes last, average and max, and checks the 100 ms target", () => {
    expect(latencyStats([10, 20, 31.4])).toEqual({
      last: 31,
      average: 20,
      max: 31,
      onTarget: true,
    });
    expect(latencyStats([90, 150]).onTarget).toBe(false);
  });
});

describe("addSample", () => {
  it("drops negative and invalid values", () => {
    expect(addSample([5], -3)).toEqual([5]);
    expect(addSample([5], Number.NaN)).toEqual([5]);
  });

  it("keeps only the latest samples", () => {
    const full = Array.from({ length: MAX_LATENCY_SAMPLES }, (_, i) => i);
    const next = addSample(full, 999);
    expect(next).toHaveLength(MAX_LATENCY_SAMPLES);
    expect(next.at(-1)).toBe(999);
    expect(next[0]).toBe(1);
  });
});

describe("summarize", () => {
  it("serializes the payload on one line", () => {
    expect(summarize({ componentId: "a", value: { pressed: true } })).toBe(
      '{"componentId":"a","value":{"pressed":true}}'
    );
    expect(summarize(undefined)).toBe("");
  });

  it("cuts long payloads", () => {
    const text = summarize({ text: "x".repeat(500) }, 20);
    expect(text).toHaveLength(20);
    expect(text.endsWith("…")).toBe(true);
  });

  it("falls back to String() when the payload cannot be serialized", () => {
    const loop: Record<string, unknown> = {};
    loop.self = loop;
    expect(summarize(loop)).toBe("[object Object]");
  });
});

describe("pushLog", () => {
  it("adds at the top and keeps the latest entries", () => {
    const entry = (id: number): LogEntry => ({
      id,
      at: id,
      direction: "in",
      event: "e",
      payload: "",
    });
    const log = Array.from({ length: MAX_LOG_ENTRIES }, (_, i) => entry(i));
    const next = pushLog(log, entry(-1));
    expect(next).toHaveLength(MAX_LOG_ENTRIES);
    expect(next[0]!.id).toBe(-1);
  });
});

describe("describeFeedback", () => {
  it("says in a few words what the phones would do", () => {
    expect(describeFeedback({ vibrate: [80, 40, 80] })).toBe("vibration 80, 40, 80 ms");
    expect(
      describeFeedback({
        sound: { waveform: "sine", frequency: 440, frequencyEnd: 220, durationMs: 200 },
        qte: { state: "start" },
      })
    ).toBe("sine sound 200 ms + QTE tone start");
    expect(describeFeedback({})).toBe("nothing");
  });
});
