import { useEffect, useId, useMemo, useRef, type PointerEvent } from "react";
import {
  MAX_ANALOG_RATE_HZ,
  MAX_POINTS_PER_INPUT,
  type DrawComponent,
  type DrawValue,
  type Point,
} from "@byoc/protocol";
import { DRAW_LINE_WIDTH, createStrokeBatcher, toZonePoint } from "./surface";
import { useFittedCanvas } from "./useFittedCanvas";

interface Props {
  component: DrawComponent;
  onInput: (componentId: string, value: DrawValue) => void;
}

const SUN = "#ffd23f";
/** Points closer than this to the previous one add nothing to the line: they are skipped. */
const MIN_DISTANCE = 0.004;

/**
 * A drawing area (E6-04): the player draws with one finger and sees the line on the phone.
 * Each stroke is sent while it is drawn, as `{ points }` from 0 to 1 from the top left corner,
 * at most 30 times per second and without losing a point. A tap sends one point (a dot); the
 * messages of a stroke join up, so the game can draw each one as its own line.
 *
 * The area is cleared when the game sends a layout with a new `id`.
 */
export function ControllerDraw({ component, onInput }: Props) {
  const hintId = useId();
  const strokes = useRef<Point[][]>([]);
  const finger = useRef<number | null>(null);
  const onInputRef = useRef(onInput);
  useEffect(() => {
    onInputRef.current = onInput;
  });

  const { canvas, repaint } = useFittedCanvas((context, width, height) => {
    context.clearRect(0, 0, width, height);
    context.strokeStyle = SUN;
    context.fillStyle = SUN;
    context.lineWidth = Math.max(2, width * DRAW_LINE_WIDTH);
    context.lineCap = "round";
    context.lineJoin = "round";
    for (const stroke of strokes.current) {
      const [first, ...rest] = stroke;
      if (!first) continue;
      context.beginPath();
      if (rest.length === 0) {
        context.arc(first.x * width, first.y * height, context.lineWidth / 2, 0, Math.PI * 2);
        context.fill();
        continue;
      }
      context.moveTo(first.x * width, first.y * height);
      for (const point of rest) context.lineTo(point.x * width, point.y * height);
      context.stroke();
    }
  });

  const batcher = useMemo(
    () =>
      createStrokeBatcher((points) => onInputRef.current(component.id, { points }), {
        maxRateHz: MAX_ANALOG_RATE_HZ,
        maxPoints: MAX_POINTS_PER_INPUT,
        minDistance: MIN_DISTANCE,
      }),
    [component.id]
  );
  useEffect(() => () => batcher.cancel(), [batcher]);

  const pointOf = (event: { clientX: number; clientY: number }, zone: DOMRect) =>
    toZonePoint(event.clientX, event.clientY, zone);

  const add = (event: PointerEvent<HTMLCanvasElement>) => {
    const zone = event.currentTarget.getBoundingClientRect();
    const stroke = strokes.current[strokes.current.length - 1];
    // The browser may group several moves into one event: use all of them for a smooth line.
    const moves = event.nativeEvent.getCoalescedEvents?.() ?? [];
    for (const move of moves.length > 0 ? moves : [event]) {
      const point = pointOf(move, zone);
      stroke?.push(point);
      batcher.move(point);
    }
    repaint();
  };

  const finish = (event: PointerEvent<HTMLCanvasElement>) => {
    if (finger.current !== event.pointerId) return;
    finger.current = null;
    batcher.end();
  };

  return (
    <div className="byoc-ctrl-surface">
      <p className="byoc-ctrl-surface__label" aria-hidden="true">
        {component.label}
      </p>
      <canvas
        ref={canvas}
        className={`byoc-ctrl-surface__zone byoc-ctrl-surface__canvas${component.disabled ? " is-disabled" : ""}`}
        role="img"
        aria-label={component.label}
        aria-describedby={hintId}
        onPointerDown={(event) => {
          // One finger draws; the others are ignored until it is lifted.
          if (component.disabled || finger.current !== null) return;
          finger.current = event.pointerId;
          event.currentTarget.setPointerCapture(event.pointerId);
          const point = pointOf(event, event.currentTarget.getBoundingClientRect());
          strokes.current.push([point]);
          batcher.start(point);
          repaint();
        }}
        onPointerMove={(event) => {
          if (finger.current === event.pointerId) add(event);
        }}
        onPointerUp={finish}
        onPointerCancel={finish}
      />
      <span id={hintId} className="byoc-ctrl-visually-hidden">
        {component.disabled
          ? "Drawing area, turned off for now."
          : "Drawing area. Draw with one finger; the drawing is shown on the TV."}
      </span>
    </div>
  );
}
