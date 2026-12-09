import { useState } from "react";
import type { ControllerLayout, InteractiveComponent, LayoutComponent } from "@byoc/protocol";

// Development only: a bare phone controller, to send inputs to a game without a phone.
// The controller simulator of the developer mode (E7-01) will replace it.

/** A value each interactive component may send, as a starting point to edit. */
const EXAMPLES: Record<InteractiveComponent, unknown> = {
  button: { pressed: true },
  dpad: { direction: "up" },
  joystick: { x: 0.5, y: -1 },
  choice: { index: 0 },
  text: { text: "Hello" },
  touch: { points: [{ x: 0.5, y: 0.5 }] },
  draw: {
    points: [
      { x: 0.1, y: 0.1 },
      { x: 0.9, y: 0.9 },
    ],
  },
  motion: { alpha: 0, beta: 45, gamma: -20 },
};

interface SimulatedControllerProps {
  playerName: string;
  layout: ControllerLayout | undefined;
  onInput: (component: string, value: unknown) => void;
}

export function SimulatedController({ playerName, layout, onInput }: SimulatedControllerProps) {
  if (!layout) {
    return <p style={{ fontSize: 14, color: "var(--byoc-mist-2)" }}>Waiting screen: no layout.</p>;
  }
  return (
    <ul style={{ listStyle: "none", padding: 0, display: "grid", gap: 8, fontSize: 14 }}>
      {layout.components.map((component, index) => (
        <li key={component.id ?? index}>
          <ComponentControl component={component} playerName={playerName} onInput={onInput} />
        </li>
      ))}
    </ul>
  );
}

function ComponentControl({
  component,
  playerName,
  onInput,
}: {
  component: LayoutComponent;
  playerName: string;
  onInput: (component: string, value: unknown) => void;
}) {
  const [json, setJson] = useState(() =>
    component.type in EXAMPLES
      ? JSON.stringify(EXAMPLES[component.type as InteractiveComponent])
      : ""
  );
  const [jsonError, setJsonError] = useState<string | null>(null);
  const flags = [component.disabled && "disabled", component.hidden && "hidden"].filter(Boolean);
  const suffix = flags.length > 0 ? ` (${flags.join(", ")})` : "";

  switch (component.type) {
    case "label":
      return <p>Label: {component.text}</p>;
    case "list":
    case "image":
    case "timer":
      return (
        <p>
          {component.type}
          {suffix}
        </p>
      );
    case "button":
      return (
        <button
          className="btn-secondary"
          // A press, then a release, like a quick tap.
          onClick={() => {
            onInput(component.id, { pressed: true });
            onInput(component.id, { pressed: false });
          }}
        >
          {component.icon ? `${component.icon} ` : ""}
          {component.label}
          {suffix}
          <span className="visually-hidden"> ({playerName})</span>
        </button>
      );
    default: {
      const fieldId = `sim-${playerName}-${component.id}`;
      return (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            try {
              onInput(component.id, JSON.parse(json));
              setJsonError(null);
            } catch {
              setJsonError("Not valid JSON");
            }
          }}
          style={{ display: "grid", gap: 4 }}
        >
          <label htmlFor={fieldId}>
            {component.type} “{component.label}”{suffix}
          </label>
          <div style={{ display: "flex", gap: 8 }}>
            <input
              id={fieldId}
              value={json}
              onChange={(event) => setJson(event.target.value)}
              style={{ flex: 1, minHeight: 44, fontFamily: "monospace", fontSize: 13 }}
            />
            <button className="btn-secondary" type="submit">
              Send<span className="visually-hidden"> {component.label}</span>
            </button>
          </div>
          {jsonError && <p role="alert">{jsonError}</p>}
        </form>
      );
    }
  }
}
