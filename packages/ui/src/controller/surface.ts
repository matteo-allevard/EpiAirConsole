import type { Point } from "@byoc/protocol";

/** Width / height of the touch zone and the drawing area: draw in the same shape on the TV. */
export const SURFACE_ASPECT_RATIO = 4 / 3;

/** Line width of a drawing, as a share of the area's width: use the same on the TV. */
export const DRAW_LINE_WIDTH = 0.012;

/** Pixel size of a canvas shown at `box` on a screen with this pixel ratio: sharp, never 0. */
export function canvasSize(
  box: { width: number; height: number },
  pixelRatio: number
): { width: number; height: number } {
  const ratio = pixelRatio > 0 ? pixelRatio : 1;
  return {
    width: Math.max(1, Math.round(box.width * ratio)),
    height: Math.max(1, Math.round(box.height * ratio)),
  };
}

const clamp = (value: number) => Math.min(1, Math.max(0, value));
/** Three decimals: a thousandth of the zone, finer than a finger, and short messages. */
const round = (value: number) => Math.round(value * 1000) / 1000;

/**
 * Where a pointer is in a zone, from 0 to 1 from the top left corner. A finger that slides out
 * of the zone stays on its edge.
 */
export function toZonePoint(
  clientX: number,
  clientY: number,
  zone: { left: number; top: number; width: number; height: number }
): Point {
  return {
    x: round(clamp((clientX - zone.left) / zone.width)),
    y: round(clamp((clientY - zone.top) / zone.height)),
  };
}

export function samePoints(a: readonly Point[], b: readonly Point[]): boolean {
  return a.length === b.length && a.every((point, i) => point.x === b[i]?.x && point.y === b[i]?.y);
}

/** How far one arrow key press moves the keyboard finger of a touch zone. */
export const KEY_STEP = 0.05;

/**
 * Keyboard finger of a touch zone: the first arrow key puts it in the centre, the next ones move
 * it by `KEY_STEP`. Returns `undefined` for any other key.
 */
export function moveKeyboardPoint(point: Point | null, key: string): Point | undefined {
  const step: Record<string, [number, number]> = {
    ArrowUp: [0, -KEY_STEP],
    ArrowDown: [0, KEY_STEP],
    ArrowLeft: [-KEY_STEP, 0],
    ArrowRight: [KEY_STEP, 0],
  };
  const move = step[key];
  if (!move) return undefined;
  if (!point) return { x: 0.5, y: 0.5 };
  return { x: round(clamp(point.x + move[0])), y: round(clamp(point.y + move[1])) };
}

/**
 * Cuts a stroke into messages of at most `maxPoints` points. Each message starts with the last
 * point of the previous one, so the game can draw every message as its own line and still get
 * a continuous stroke.
 */
export function chunkStroke(points: readonly Point[], maxPoints: number): Point[][] {
  if (points.length <= maxPoints) return points.length > 0 ? [[...points]] : [];
  const chunks: Point[][] = [];
  for (let start = 0; start < points.length - 1; start += maxPoints - 1) {
    chunks.push(points.slice(start, start + maxPoints));
  }
  return chunks;
}

export interface StrokeBatcher {
  /** A finger touches the area: a new stroke starts, and its first point is sent at once. */
  start(point: Point): void;
  /** The finger moves: the point joins the stroke, sent with the next message. */
  move(point: Point): void;
  /** The finger is lifted: the rest of the stroke is sent at once. */
  end(): void;
  /** Drops what is not sent yet and stops the timer. */
  cancel(): void;
}

/**
 * Sends the strokes of a drawing area at most `maxRateHz` times per second, without losing a
 * point: the points gathered between two messages go in the next one. A tap sends a single
 * point (a dot); a stroke sends lines that join up (see `chunkStroke`). Points closer than
 * `minDistance` to the previous one are skipped.
 */
export function createStrokeBatcher(
  send: (points: Point[]) => void,
  options: { maxRateHz: number; maxPoints: number; minDistance: number }
): StrokeBatcher {
  const interval = 1000 / options.maxRateHz;
  let drawing = false;
  let pending: Point[] = [];
  /** Last point sent of the current stroke: the next message starts with it. */
  let joint: Point | null = null;
  let last: Point | null = null;
  let lastTime = -Infinity;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const stopTimer = () => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  };

  const flush = () => {
    stopTimer();
    if (pending.length === 0) return;
    const points = joint ? [joint, ...pending] : pending;
    pending = [];
    for (const chunk of chunkStroke(points, options.maxPoints)) send(chunk);
    joint = points[points.length - 1] ?? null;
    lastTime = Date.now();
  };

  const schedule = () => {
    const wait = lastTime + interval - Date.now();
    if (wait <= 0) flush();
    else if (timer === null) timer = setTimeout(flush, wait);
  };

  const end = () => {
    if (!drawing) return;
    flush();
    drawing = false;
    joint = null;
    last = null;
  };

  return {
    start(point) {
      end();
      drawing = true;
      joint = null;
      last = point;
      pending = [point];
      schedule();
    },
    move(point) {
      if (!drawing || !last) return;
      if (Math.hypot(point.x - last.x, point.y - last.y) < options.minDistance) return;
      last = point;
      pending.push(point);
      schedule();
    },
    end,
    cancel() {
      stopTimer();
      drawing = false;
      pending = [];
      joint = null;
      last = null;
    },
  };
}
