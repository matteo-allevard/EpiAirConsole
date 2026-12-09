import { useEffect, useId, useMemo, useRef, type PointerEvent } from "react";
import {
  MAX_ANALOG_RATE_HZ,
  type Direction,
  type JoystickComponent,
  type JoystickValue,
} from "@byoc/protocol";
import { createChangeThrottle } from "./change-throttle";
import { directionFromKey, joystickFromKeys, joystickVector, sameJoystick } from "./input-math";

interface Props {
  component: JoystickComponent;
  onInput: (componentId: string, value: JoystickValue) => void;
}

const IDLE: JoystickValue = { x: 0, y: 0 };

/**
 * A virtual analog stick: sends { x, y } in [-1, 1] (y = -1 is up), at most 30 times per second
 * and only when the value changes; { x: 0, y: 0 } is sent as soon as the finger is lifted.
 * With a keyboard, the arrow keys push the stick to the edge.
 */
export function ControllerJoystick({ component, onInput }: Props) {
  const hintId = useId();
  const knob = useRef<HTMLSpanElement>(null);
  const keys = useRef(new Set<Direction>());
  const onInputRef = useRef(onInput);
  useEffect(() => {
    onInputRef.current = onInput;
  });

  const throttle = useMemo(
    () =>
      createChangeThrottle<JoystickValue>((value) => onInputRef.current(component.id, value), {
        maxRateHz: MAX_ANALOG_RATE_HZ,
        equals: sameJoystick,
      }),
    [component.id]
  );
  useEffect(() => () => throttle.cancel(), [throttle]);

  const move = (value: JoystickValue) => {
    if (knob.current) {
      // The knob travels up to 35% of the base size from the centre.
      knob.current.style.transform = `translate(${value.x * 35}%, ${value.y * 35}%) translate(-50%, -50%)`;
    }
    throttle.push(value);
  };

  const release = () => {
    move(IDLE);
    throttle.flush();
  };

  const fromPointer = (event: PointerEvent<HTMLButtonElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    move(
      joystickVector(
        event.clientX - (box.left + box.width / 2),
        event.clientY - (box.top + box.height / 2),
        box.width * 0.35
      )
    );
  };

  return (
    <div className="byoc-ctrl-joystick">
      <button
        type="button"
        className="byoc-ctrl-joystick__base"
        aria-label={component.label}
        aria-describedby={hintId}
        disabled={component.disabled}
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          fromPointer(event);
        }}
        onPointerMove={(event) => {
          if (event.currentTarget.hasPointerCapture(event.pointerId)) fromPointer(event);
        }}
        onPointerUp={release}
        onPointerCancel={release}
        onKeyDown={(event) => {
          const direction = directionFromKey(event.key);
          if (!direction) return;
          event.preventDefault(); // no page scroll
          keys.current.add(direction);
          move(joystickFromKeys(keys.current));
        }}
        onKeyUp={(event) => {
          const direction = directionFromKey(event.key);
          if (!direction) return;
          keys.current.delete(direction);
          move(joystickFromKeys(keys.current));
          throttle.flush();
        }}
        onBlur={() => {
          keys.current.clear();
          release();
        }}
      >
        <span ref={knob} className="byoc-ctrl-joystick__knob" aria-hidden="true" />
      </button>
      <span id={hintId} className="byoc-ctrl-visually-hidden">
        Joystick. Drag with a finger, or use the arrow keys.
      </span>
    </div>
  );
}
