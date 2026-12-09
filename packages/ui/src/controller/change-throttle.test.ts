import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createChangeThrottle } from "./change-throttle";

describe("createChangeThrottle", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(0);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  const make = () => {
    const sent: number[] = [];
    const throttle = createChangeThrottle<number>((v) => sent.push(v), {
      maxRateHz: 10, // one message every 100 ms
      equals: (a, b) => a === b,
    });
    return { sent, throttle };
  };

  it("sends the first value immediately", () => {
    const { sent, throttle } = make();
    throttle.push(1);
    expect(sent).toEqual([1]);
  });

  it("ignores a value equal to the last one sent", () => {
    const { sent, throttle } = make();
    throttle.push(1);
    vi.advanceTimersByTime(200);
    throttle.push(1);
    expect(sent).toEqual([1]);
  });

  it("sends only the latest value of a burst, at the next slot", () => {
    const { sent, throttle } = make();
    throttle.push(1);
    throttle.push(2);
    throttle.push(3);
    expect(sent).toEqual([1]);
    vi.advanceTimersByTime(100);
    expect(sent).toEqual([1, 3]);
  });

  it("flush sends the pending value right away", () => {
    const { sent, throttle } = make();
    throttle.push(1);
    throttle.push(0);
    throttle.flush();
    expect(sent).toEqual([1, 0]);
    vi.advanceTimersByTime(500);
    expect(sent).toEqual([1, 0]);
  });

  it("does not resend when the burst ends on the value already sent", () => {
    const { sent, throttle } = make();
    throttle.push(1);
    throttle.push(2);
    throttle.push(1);
    vi.advanceTimersByTime(100);
    expect(sent).toEqual([1]);
  });

  it("cancel drops the pending value", () => {
    const { sent, throttle } = make();
    throttle.push(1);
    throttle.push(2);
    throttle.cancel();
    vi.advanceTimersByTime(500);
    throttle.flush();
    expect(sent).toEqual([1]);
  });

  it("keeps to the maximum rate under a continuous stream", () => {
    const { sent, throttle } = make();
    for (let t = 0; t < 1000; t += 10) {
      throttle.push(t);
      vi.advanceTimersByTime(10);
    }
    expect(sent.length).toBeLessThanOrEqual(11);
  });
});
