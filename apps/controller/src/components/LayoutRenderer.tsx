import type { ControllerLayout, LayoutComponent } from "@byoc/protocol";

// Draws the label and button components. The other components come with E6.
export function LayoutRenderer({
  layout,
  onInput,
}: {
  layout: ControllerLayout;
  onInput: (component: string, value: unknown) => void;
}) {
  return (
    <>
      {layout.components
        .filter((component) => !component.hidden)
        .map((component, index) => (
          <Component key={component.id ?? index} component={component} onInput={onInput} />
        ))}
    </>
  );
}

function Component({
  component,
  onInput,
}: {
  component: LayoutComponent;
  onInput: (component: string, value: unknown) => void;
}) {
  if (component.type === "label") {
    return <p style={{ fontSize: 20, textAlign: "center", margin: 0 }}>{component.text}</p>;
  }

  if (component.type === "button") {
    return (
      <button
        className="btn-primary"
        disabled={component.disabled}
        // A tap is a press then a release (ADR 0005 §5). Holding a button comes with E6-01.
        onClick={() => {
          onInput(component.id, { pressed: true });
          onInput(component.id, { pressed: false });
        }}
        style={{ width: "100%", minHeight: 64 }}
      >
        {component.icon && <span aria-hidden="true">{component.icon} </span>}
        {component.label}
      </button>
    );
  }

  return null;
}
