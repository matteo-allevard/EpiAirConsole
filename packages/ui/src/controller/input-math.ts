import type { Direction, JoystickValue } from "@byoc/protocol";

/** Distance from the centre, as a share of the radius, under which a stick or pad reads as idle. */
export const DEFAULT_DEAD_ZONE = 0.15;

const round2 = (n: number): number => {
  const r = Math.round(n * 100) / 100;
  return r === 0 ? 0 : r; // never send -0
};

/**
 * Converts a finger offset from the joystick centre (in pixels) to a value in the unit circle.
 * Inside the dead zone the stick is idle; beyond the radius the value is clamped to length 1.
 */
export function joystickVector(
  dx: number,
  dy: number,
  radius: number,
  deadZone = DEFAULT_DEAD_ZONE
): JoystickValue {
  if (radius <= 0) return { x: 0, y: 0 };
  let x = dx / radius;
  let y = dy / radius;
  const length = Math.hypot(x, y);
  if (length < deadZone) return { x: 0, y: 0 };
  if (length > 1) {
    x /= length;
    y /= length;
  }
  return { x: round2(x), y: round2(y) };
}

/** Joystick value for a set of arrow keys held down (keyboard alternative). */
export function joystickFromKeys(keys: ReadonlySet<Direction>): JoystickValue {
  const x = (keys.has("right") ? 1 : 0) - (keys.has("left") ? 1 : 0);
  const y = (keys.has("down") ? 1 : 0) - (keys.has("up") ? 1 : 0);
  if (x !== 0 && y !== 0) return { x: round2(x * Math.SQRT1_2), y: round2(y * Math.SQRT1_2) };
  return { x, y };
}

export const sameJoystick = (a: JoystickValue, b: JoystickValue): boolean =>
  a.x === b.x && a.y === b.y;

/**
 * Direction of a finger on the d-pad, from its offset to the pad centre (in pixels).
 * The dominant axis wins; inside the dead zone the pad is idle.
 */
export function dpadDirection(
  dx: number,
  dy: number,
  radius: number,
  deadZone = DEFAULT_DEAD_ZONE
): Direction | null {
  if (radius <= 0 || Math.hypot(dx, dy) < radius * deadZone) return null;
  if (Math.abs(dx) > Math.abs(dy)) return dx > 0 ? "right" : "left";
  return dy > 0 ? "down" : "up";
}

/** Arrow key → direction, or null for any other key. */
export function directionFromKey(key: string): Direction | null {
  switch (key) {
    case "ArrowUp":
      return "up";
    case "ArrowDown":
      return "down";
    case "ArrowLeft":
      return "left";
    case "ArrowRight":
      return "right";
    default:
      return null;
  }
}
