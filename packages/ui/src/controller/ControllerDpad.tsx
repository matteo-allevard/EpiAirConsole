import { useRef, useState, type PointerEvent } from "react";
import { DIRECTIONS, type Direction, type DpadComponent, type DpadValue } from "@byoc/protocol";
import { directionFromKey, dpadDirection } from "./input-math";

interface Props {
  component: DpadComponent;
  onInput: (componentId: string, value: DpadValue) => void;
}

const NAMES: Record<Direction, string> = { up: "Up", down: "Down", left: "Left", right: "Right" };
const ARROWS: Record<Direction, string> = { up: "▲", down: "▼", left: "◀", right: "▶" };

/**
 * A directional pad: sends { direction } while a direction is held and { direction: null } on
 * release. The finger can slide from one direction to another without lifting.
 * Each direction is also a real button, for the keyboard and screen readers.
 */
export function ControllerDpad({ component, onInput }: Props) {
  const [active, setActive] = useState<Direction | null>(null);
  const activeRef = useRef<Direction | null>(null);
  const handled = useRef(false);

  const set = (direction: Direction | null) => {
    if (activeRef.current === direction) return;
    activeRef.current = direction;
    setActive(direction);
    onInput(component.id, { direction });
  };

  const fromPointer = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    set(
      dpadDirection(
        event.clientX - (box.left + box.width / 2),
        event.clientY - (box.top + box.height / 2),
        box.width / 2
      )
    );
  };

  return (
    <div
      role="group"
      aria-label={component.label}
      className="byoc-ctrl-dpad"
      onPointerDown={(event) => {
        if (component.disabled) return;
        handled.current = true;
        event.currentTarget.setPointerCapture(event.pointerId);
        fromPointer(event);
      }}
      onPointerMove={(event) => {
        if (event.currentTarget.hasPointerCapture(event.pointerId)) fromPointer(event);
      }}
      onPointerUp={() => set(null)}
      onPointerCancel={() => set(null)}
    >
      {DIRECTIONS.map((direction) => (
        <button
          key={direction}
          type="button"
          className={`byoc-ctrl-dpad__${direction}${active === direction ? " is-pressed" : ""}`}
          aria-label={NAMES[direction]}
          disabled={component.disabled}
          onKeyDown={(event) => {
            if (event.repeat) return;
            const fromArrow = directionFromKey(event.key);
            if (fromArrow) {
              event.preventDefault(); // no page scroll
              set(fromArrow);
            } else if (event.key === " " || event.key === "Enter") {
              handled.current = true;
              set(direction);
            }
          }}
          onKeyUp={(event) => {
            if (directionFromKey(event.key) || event.key === " " || event.key === "Enter") {
              set(null);
            }
          }}
          onClick={() => {
            if (handled.current) {
              handled.current = false;
              return;
            }
            // Screen readers: one activation = one short press.
            set(direction);
            set(null);
          }}
        >
          <span aria-hidden="true">{ARROWS[direction]}</span>
        </button>
      ))}
    </div>
  );
}
