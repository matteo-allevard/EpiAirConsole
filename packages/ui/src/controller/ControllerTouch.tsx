import { useEffect, useId, useMemo, useRef, type PointerEvent } from "react";
import {
  MAX_ANALOG_RATE_HZ,
  MAX_POINTS_PER_INPUT,
  type Point,
  type TouchComponent,
  type TouchValue,
} from "@byoc/protocol";
import { createChangeThrottle } from "./change-throttle";
import { moveKeyboardPoint, samePoints, toZonePoint } from "./surface";
import { useFittedCanvas } from "./useFittedCanvas";

interface Props {
  component: TouchComponent;
  onInput: (componentId: string, value: TouchValue) => void;
}

const SUN = "#ffd23f";

/**
 * A free touch zone (E6-04), like a trackpad: sends `{ points }` with one point per finger on
 * the zone, from 0 to 1 from the top left corner, at most 30 times per second and only when
 * something moved. `{ points: [] }` is sent as soon as the last finger is lifted.
 * With a keyboard, the arrow keys move one finger and Escape lifts it.
 */
export function ControllerTouch({ component, onInput }: Props) {
  const hintId = useId();
  const fingers = useRef(new Map<number, Point>());
  const keyFinger = useRef<Point | null>(null);
  const onInputRef = useRef(onInput);
  useEffect(() => {
    onInputRef.current = onInput;
  });

  const current = () => {
    const points = [...fingers.current.values()];
    if (keyFinger.current) points.push(keyFinger.current);
    return points.slice(0, MAX_POINTS_PER_INPUT);
  };

  const { canvas, repaint } = useFittedCanvas((context, width, height) => {
    context.clearRect(0, 0, width, height);
    context.fillStyle = SUN;
    const radius = Math.max(8, width * 0.04);
    for (const point of current()) {
      context.beginPath();
      context.arc(point.x * width, point.y * height, radius, 0, Math.PI * 2);
      context.fill();
    }
  });

  const throttle = useMemo(
    () =>
      createChangeThrottle<Point[]>((points) => onInputRef.current(component.id, { points }), {
        maxRateHz: MAX_ANALOG_RATE_HZ,
        equals: samePoints,
      }),
    [component.id]
  );
  useEffect(() => () => throttle.cancel(), [throttle]);

  const update = () => {
    const points = current();
    repaint();
    throttle.push(points);
    // Lifting the last finger is sent at once, like releasing a button.
    if (points.length === 0) throttle.flush();
  };

  const place = (event: PointerEvent<HTMLButtonElement>) => {
    const zone = event.currentTarget.getBoundingClientRect();
    fingers.current.set(event.pointerId, toZonePoint(event.clientX, event.clientY, zone));
    update();
  };

  const lift = (event: PointerEvent<HTMLButtonElement>) => {
    if (fingers.current.delete(event.pointerId)) update();
  };

  const liftAll = () => {
    if (fingers.current.size === 0 && !keyFinger.current) return;
    fingers.current.clear();
    keyFinger.current = null;
    update();
  };

  return (
    <div className="byoc-ctrl-surface">
      <p className="byoc-ctrl-surface__label" aria-hidden="true">
        {component.label}
      </p>
      <button
        type="button"
        className="byoc-ctrl-surface__zone"
        aria-label={component.label}
        aria-describedby={hintId}
        disabled={component.disabled}
        onPointerDown={(event) => {
          if (component.disabled) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          place(event);
        }}
        onPointerMove={(event) => {
          if (fingers.current.has(event.pointerId)) place(event);
        }}
        onPointerUp={lift}
        onPointerCancel={lift}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            liftAll();
            return;
          }
          const point = moveKeyboardPoint(keyFinger.current, event.key);
          if (!point) return;
          event.preventDefault(); // no page scroll
          keyFinger.current = point;
          update();
        }}
        onBlur={liftAll}
      >
        <canvas ref={canvas} className="byoc-ctrl-surface__canvas" aria-hidden="true" />
      </button>
      <span id={hintId} className="byoc-ctrl-visually-hidden">
        Touch zone. Touch and slide with your fingers, or move with the arrow keys and lift with
        Escape.
      </span>
    </div>
  );
}
