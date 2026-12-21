import { describe, expect, it, vi } from "vitest";
import { playFeedback, vibrationLength, type FeedbackDevice } from "./feedback";

function device(vibrate?: FeedbackDevice["vibrate"]) {
  return { vibrate, flash: vi.fn() };
}

describe("vibrationLength", () => {
  it("adds the vibrations and leaves out the pauses", () => {
    expect(vibrationLength([200])).toBe(200);
    expect(vibrationLength([80, 40, 80])).toBe(160);
    expect(vibrationLength([0, 500])).toBe(0);
  });
});

describe("playFeedback", () => {
  it("vibrates with the pattern and flashes the screen as long as the vibration", () => {
    const vibrate = vi.fn(() => true);
    const phone = device(vibrate);
    expect(playFeedback({ vibrate: [300, 100, 300] }, phone)).toBe(true);
    expect(vibrate).toHaveBeenCalledWith([300, 100, 300]);
    expect(phone.flash).toHaveBeenCalledWith(600);
  });

  it("only flashes on a phone that cannot vibrate, such as an iPhone", () => {
    const phone = device();
    expect(playFeedback({ vibrate: [200] }, phone)).toBe(false);
    expect(phone.flash).toHaveBeenCalledWith(200);
  });

  it("keeps the flash visible but short", () => {
    const phone = device();
    playFeedback({ vibrate: [20] }, phone);
    playFeedback({ vibrate: [2000, 0, 2000] }, phone);
    expect(phone.flash).toHaveBeenNthCalledWith(1, 150);
    expect(phone.flash).toHaveBeenNthCalledWith(2, 1000);
  });

  it("reports a vibration the browser refused or that throws", () => {
    expect(
      playFeedback(
        { vibrate: [100] },
        device(() => false)
      )
    ).toBe(false);
    const throwing = device(() => {
      throw new Error("blocked");
    });
    expect(playFeedback({ vibrate: [100] }, throwing)).toBe(false);
    expect(throwing.flash).toHaveBeenCalled();
  });
});
