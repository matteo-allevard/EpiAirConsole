import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Point } from "@byoc/protocol";
import {
  KEY_STEP,
  canvasSize,
  chunkStroke,
  createStrokeBatcher,
  moveKeyboardPoint,
  samePoints,
  toZonePoint,
} from "./surface";

const zone = { left: 100, top: 50, width: 400, height: 300 };
const p = (x: number, y: number): Point => ({ x, y });

describe("canvasSize", () => {
  it("follows the size on the page times the pixel ratio, in whole pixels", () => {
    expect(canvasSize({ width: 320.4, height: 240.3 }, 2)).toEqual({ width: 641, height: 481 });
  });

  it("never returns 0, and treats a missing ratio as 1", () => {
    expect(canvasSize({ width: 0, height: 0 }, 3)).toEqual({ width: 1, height: 1 });
    expect(canvasSize({ width: 100, height: 75 }, 0)).toEqual({ width: 100, height: 75 });
  });
});

describe("toZonePoint", () => {
  it("gives the position from 0 to 1 from the top left corner", () => {
    expect(toZonePoint(100, 50, zone)).toEqual(p(0, 0));
    expect(toZonePoint(300, 200, zone)).toEqual(p(0.5, 0.5));
    expect(toZonePoint(500, 350, zone)).toEqual(p(1, 1));
  });

  it("keeps a finger that slides out of the zone on its edge", () => {
    expect(toZonePoint(0, 1000, zone)).toEqual(p(0, 1));
  });

  it("rounds to three decimals", () => {
    expect(toZonePoint(100 + 400 / 3, 50, zone)).toEqual(p(0.333, 0));
  });
});

describe("samePoints", () => {
  it("compares lists of points by value", () => {
    expect(samePoints([p(0.1, 0.2)], [p(0.1, 0.2)])).toBe(true);
    expect(samePoints([p(0.1, 0.2)], [p(0.1, 0.3)])).toBe(false);
    expect(samePoints([p(0.1, 0.2)], [])).toBe(false);
    expect(samePoints([], [])).toBe(true);
  });
});

describe("moveKeyboardPoint", () => {
  it("puts the keyboard finger in the centre at the first arrow key", () => {
    expect(moveKeyboardPoint(null, "ArrowLeft")).toEqual(p(0.5, 0.5));
  });

  it("moves it by one step per key, and stops at the edges", () => {
    expect(moveKeyboardPoint(p(0.5, 0.5), "ArrowRight")).toEqual(p(0.5 + KEY_STEP, 0.5));
    expect(moveKeyboardPoint(p(0.5, 0.5), "ArrowUp")).toEqual(p(0.5, 0.5 - KEY_STEP));
    expect(moveKeyboardPoint(p(0.02, 1), "ArrowLeft")).toEqual(p(0, 1));
    expect(moveKeyboardPoint(p(0.5, 1), "ArrowDown")).toEqual(p(0.5, 1));
  });

  it("ignores other keys", () => {
    expect(moveKeyboardPoint(p(0.5, 0.5), "Enter")).toBe(undefined);
  });
});

describe("chunkStroke", () => {
  const line = (n: number) => Array.from({ length: n }, (_, i) => p(i / 1000, 0));

  it("keeps a short stroke in one message, and sends nothing for no point", () => {
    expect(chunkStroke(line(1), 4)).toEqual([line(1)]);
    expect(chunkStroke(line(4), 4)).toEqual([line(4)]);
    expect(chunkStroke([], 4)).toEqual([]);
  });

  it("starts each message with the last point of the previous one", () => {
    const points = line(6);
    expect(chunkStroke(points, 4)).toEqual([points.slice(0, 4), points.slice(3, 6)]);
    expect(chunkStroke(line(7), 4)).toEqual([line(7).slice(0, 4), line(7).slice(3, 7)]);
  });

  it("never exceeds the limit and never loses a point", () => {
    const points = line(200);
    const chunks = chunkStroke(points, 64);
    for (const chunk of chunks) expect(chunk.length).toBeLessThanOrEqual(64);
    const joined = chunks.flatMap((chunk, i) => (i === 0 ? chunk : chunk.slice(1)));
    expect(joined).toEqual(points);
  });
});

describe("createStrokeBatcher", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(0);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  const make = (maxPoints = 64) => {
    const sent: Point[][] = [];
    const batcher = createStrokeBatcher((points) => sent.push(points), {
      maxRateHz: 10, // one message every 100 ms
      maxPoints,
      minDistance: 0.01,
    });
    return { sent, batcher };
  };

  it("sends a tap as a single point, at once", () => {
    const { sent, batcher } = make();
    batcher.start(p(0.5, 0.5));
    batcher.end();
    expect(sent).toEqual([[p(0.5, 0.5)]]);
  });

  it("gathers the points of a stroke and sends them at most once per slot", () => {
    const { sent, batcher } = make();
    batcher.start(p(0.1, 0.1));
    batcher.move(p(0.2, 0.1));
    batcher.move(p(0.3, 0.1));
    expect(sent).toEqual([[p(0.1, 0.1)]]);
    vi.advanceTimersByTime(100);
    expect(sent).toEqual([[p(0.1, 0.1)], [p(0.1, 0.1), p(0.2, 0.1), p(0.3, 0.1)]]);
  });

  it("sends the rest of the stroke at once when the finger is lifted", () => {
    const { sent, batcher } = make();
    batcher.start(p(0.1, 0.1));
    batcher.move(p(0.2, 0.1));
    batcher.end();
    expect(sent).toEqual([[p(0.1, 0.1)], [p(0.1, 0.1), p(0.2, 0.1)]]);
    vi.advanceTimersByTime(500);
    expect(sent).toHaveLength(2);
  });

  it("does not join two strokes", () => {
    const { sent, batcher } = make();
    batcher.start(p(0.1, 0.1));
    batcher.end();
    vi.advanceTimersByTime(100);
    batcher.start(p(0.9, 0.9));
    batcher.end();
    expect(sent).toEqual([[p(0.1, 0.1)], [p(0.9, 0.9)]]);
  });

  it("skips points too close to the previous one, and moves without a stroke", () => {
    const { sent, batcher } = make();
    batcher.move(p(0.4, 0.4));
    batcher.start(p(0.1, 0.1));
    batcher.move(p(0.105, 0.1));
    batcher.end();
    expect(sent).toEqual([[p(0.1, 0.1)]]);
  });

  it("splits a long burst into joined messages within the limit", () => {
    const { sent, batcher } = make(4);
    batcher.start(p(0, 0));
    for (let i = 1; i <= 5; i++) batcher.move(p(i / 10, 0));
    batcher.end();
    expect(sent).toEqual([
      [p(0, 0)],
      [p(0, 0), p(0.1, 0), p(0.2, 0), p(0.3, 0)],
      [p(0.3, 0), p(0.4, 0), p(0.5, 0)],
    ]);
  });

  it("cancel drops what is not sent yet", () => {
    const { sent, batcher } = make();
    batcher.start(p(0.1, 0.1));
    batcher.move(p(0.2, 0.1));
    batcher.cancel();
    vi.advanceTimersByTime(500);
    expect(sent).toEqual([[p(0.1, 0.1)]]);
  });
});
