import type { GameLayout, LayoutComponent } from "@byoc/protocol";

export function LayoutRenderer({
  layout,
  onInput,
}: {
  layout: GameLayout;
  onInput: (componentId: string, value: unknown) => void;
}) {
  return (
    <>
      {layout.components.map((c, i) => (
        <Component key={c.id ?? i} component={c} onInput={onInput} />
      ))}
    </>
  );
}

function Component({
  component,
  onInput,
}: {
  component: LayoutComponent;
  onInput: (componentId: string, value: unknown) => void;
}) {
  if (component.type === "label") {
    return <p style={{ fontSize: 20, textAlign: "center", margin: 0 }}>{component.text}</p>;
  }

  if (component.type === "button") {
    const id = component.id ?? "button";
    return (
      <button
        className="btn-primary"
        onClick={() => onInput(id, { pressed: true })}
        style={{ width: "100%", minHeight: 64 }}
      >
        {component.label ?? id}
      </button>
    );
  }

  return null;
}
