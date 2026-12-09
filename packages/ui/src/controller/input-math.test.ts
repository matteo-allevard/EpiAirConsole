import { describe, expect, it } from "vitest";
import {
  directionFromKey,
  dpadDirection,
  joystickFromKeys,
  joystickVector,
  sameJoystick,
} from "./input-math";

describe("joystickVector", () => {
  it("is idle inside the dead zone", () => {
    expect(joystickVector(5, -5, 100)).toEqual({ x: 0, y: 0 });
  });

  it("scales the offset by the radius", () => {
    expect(joystickVector(50, -25, 100)).toEqual({ x: 0.5, y: -0.25 });
  });

  it("clamps to the unit circle beyond the radius", () => {
    expect(joystickVector(300, 0, 100)).toEqual({ x: 1, y: 0 });
    const { x, y } = joystickVector(300, 300, 100);
    expect(x).toBeCloseTo(0.71, 2);
    expect(y).toBeCloseTo(0.71, 2);
  });

  it("never returns -0 and handles a zero radius", () => {
    expect(Object.is(joystickVector(-0.001, 80, 100).x, -0)).toBe(false);
    expect(joystickVector(10, 10, 0)).toEqual({ x: 0, y: 0 });
  });
});

describe("joystickFromKeys", () => {
  it("maps single and combined arrow keys", () => {
    expect(joystickFromKeys(new Set())).toEqual({ x: 0, y: 0 });
    expect(joystickFromKeys(new Set(["left"]))).toEqual({ x: -1, y: 0 });
    expect(joystickFromKeys(new Set(["up", "right"]))).toEqual({ x: 0.71, y: -0.71 });
    expect(joystickFromKeys(new Set(["up", "down"]))).toEqual({ x: 0, y: 0 });
  });
});

describe("sameJoystick", () => {
  it("compares both axes", () => {
    expect(sameJoystick({ x: 0.5, y: 0 }, { x: 0.5, y: 0 })).toBe(true);
    expect(sameJoystick({ x: 0.5, y: 0 }, { x: 0.5, y: 0.1 })).toBe(false);
  });
});

describe("dpadDirection", () => {
  it("picks the dominant axis", () => {
    expect(dpadDirection(40, 10, 100)).toBe("right");
    expect(dpadDirection(-40, 10, 100)).toBe("left");
    expect(dpadDirection(10, 40, 100)).toBe("down");
    expect(dpadDirection(10, -40, 100)).toBe("up");
  });

  it("is idle inside the dead zone or with no radius", () => {
    expect(dpadDirection(5, 5, 100)).toBeNull();
    expect(dpadDirection(50, 0, 0)).toBeNull();
  });
});

describe("directionFromKey", () => {
  it("maps arrow keys only", () => {
    expect(directionFromKey("ArrowUp")).toBe("up");
    expect(directionFromKey("ArrowDown")).toBe("down");
    expect(directionFromKey("ArrowLeft")).toBe("left");
    expect(directionFromKey("ArrowRight")).toBe("right");
    expect(directionFromKey("Enter")).toBeNull();
  });
});
