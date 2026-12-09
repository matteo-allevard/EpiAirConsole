import { useRef, useState } from "react";
import type { ButtonComponent, ButtonValue } from "@byoc/protocol";

interface Props {
  component: ButtonComponent;
  onInput: (componentId: string, value: ButtonValue) => void;
}

const isActivationKey = (key: string) => key === " " || key === "Enter";

/**
 * A momentary button: sends { pressed: true } when touched and { pressed: false } when released.
 * Works with touch, mouse, keyboard (Space, Enter) and screen readers (a single activation sends
 * a press and a release).
 */
export function ControllerButton({ component, onInput }: Props) {
  const [pressed, setPressed] = useState(false);
  const pressedRef = useRef(false);
  // Set by pointer and key presses, so that the click that follows them is not counted twice.
  const handled = useRef(false);

  const press = (down: boolean) => {
    if (pressedRef.current === down) return;
    pressedRef.current = down;
    setPressed(down);
    onInput(component.id, { pressed: down });
  };

  const className = [
    "byoc-ctrl-button",
    component.size === "large" ? "byoc-ctrl-button--large" : "",
    pressed ? "is-pressed" : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <button
      type="button"
      className={className}
      disabled={component.disabled}
      aria-label={component.label}
      onPointerDown={(event) => {
        handled.current = true;
        event.currentTarget.setPointerCapture(event.pointerId);
        press(true);
      }}
      onPointerUp={() => press(false)}
      onPointerCancel={() => press(false)}
      onLostPointerCapture={() => press(false)}
      onKeyDown={(event) => {
        if (!isActivationKey(event.key) || event.repeat) return;
        handled.current = true;
        press(true);
      }}
      onKeyUp={(event) => {
        if (isActivationKey(event.key)) press(false);
      }}
      onClick={() => {
        if (handled.current) {
          handled.current = false;
          return;
        }
        // Screen readers activate a button with a click only, without pointer or key events.
        press(true);
        press(false);
      }}
    >
      {component.icon ? (
        <span className="byoc-ctrl-button__icon" aria-hidden="true">
          {component.icon}
        </span>
      ) : (
        component.label
      )}
    </button>
  );
}
