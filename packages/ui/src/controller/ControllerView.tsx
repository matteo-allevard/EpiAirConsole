import "./controller.css";
import { useEffect, useState } from "react";
import type { LayoutComponent, ControllerInputValue, ControllerLayout } from "@byoc/protocol";
import { ControllerButton } from "./ControllerButton";
import { ControllerDpad } from "./ControllerDpad";
import { ControllerJoystick } from "./ControllerJoystick";
import { ControllerChoice } from "./ControllerChoice";
import { ControllerText } from "./ControllerText";
import { ControllerTouch } from "./ControllerTouch";
import { ControllerDraw } from "./ControllerDraw";
import { isWrongOrientation, lockOrientation, unlockOrientation } from "./device";

export type ControllerInputHandler = (componentId: string, value: ControllerInputValue) => void;

interface Props {
  layout: ControllerLayout;
  onInput: ControllerInputHandler;
}

function usePortrait(): boolean {
  const query = "(orientation: portrait)";
  const [portrait, setPortrait] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const media = window.matchMedia(query);
    const update = () => setPortrait(media.matches);
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  return portrait;
}

function Component({
  component,
  onInput,
}: {
  component: LayoutComponent;
  onInput: ControllerInputHandler;
}) {
  if (component.hidden) return null;
  switch (component.type) {
    case "label":
      return <p className="byoc-ctrl-label">{component.text}</p>;
    case "button":
      return <ControllerButton component={component} onInput={onInput} />;
    case "dpad":
      return <ControllerDpad component={component} onInput={onInput} />;
    case "joystick":
      return <ControllerJoystick component={component} onInput={onInput} />;
    case "choice":
      return <ControllerChoice component={component} onInput={onInput} />;
    case "text":
      return <ControllerText component={component} onInput={onInput} />;
    case "touch":
      return <ControllerTouch component={component} onInput={onInput} />;
    case "draw":
      return <ControllerDraw component={component} onInput={onInput} />;
  }
}

/**
 * Draws a controller layout sent by a game (ADR 0005, §5) with the platform's components,
 * and reports every input with the id of the component that produced it.
 *
 * A layout with a new `id` starts afresh: typed text, picked answers and drawings are cleared.
 * A layout sent again with the same `id` updates the screen and keeps what the player is doing.
 */
export function ControllerView({ layout, onInput }: Props) {
  const portrait = usePortrait();
  const wrongWay = isWrongOrientation(layout.orientation, portrait);

  // Locked while the layout asks for an orientation, released as soon as it does not: the next
  // layout may have none (E6-05), or the controller may leave the screen at the end of the game.
  useEffect(() => {
    if (!layout.orientation) return;
    void lockOrientation(layout.orientation);
    return () => unlockOrientation();
  }, [layout.orientation]);

  return (
    <div
      className={`byoc-ctrl-view byoc-ctrl-view--${layout.orientation ?? "any"}`}
      data-layout={layout.id}
    >
      {layout.components.map((component) => (
        <Component key={`${layout.id}/${component.id}`} component={component} onInput={onInput} />
      ))}
      {wrongWay && (
        <div className="byoc-ctrl-rotate" role="alert">
          <span aria-hidden="true" className="byoc-ctrl-rotate__icon">
            ⟳
          </span>
          <p>Turn your phone to {layout.orientation} to play.</p>
        </div>
      )}
    </div>
  );
}
