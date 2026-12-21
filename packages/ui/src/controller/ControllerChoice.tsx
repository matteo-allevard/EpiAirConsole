import { useState } from "react";
import type { ChoiceComponent, ChoiceValue } from "@byoc/protocol";
import { pickedIndex } from "./text-choice";

interface Props {
  component: ChoiceComponent;
  onInput: (componentId: string, value: ChoiceValue) => void;
}

/**
 * A question with 2 to 12 answers, one large button each (E6-03), for votes and multiple choice.
 * A tap sends `{ index }` at once. The picked answer stays marked with a check mark, not only
 * with a colour, and a tap on another answer changes the vote. The game decides when the vote
 * is over, for example by disabling the component.
 */
export function ControllerChoice({ component, onInput }: Props) {
  const [pick, setPick] = useState<{ options: readonly string[]; index: number } | null>(null);
  const picked = pickedIndex(pick, component.options);

  return (
    <fieldset className="byoc-ctrl-choice" disabled={component.disabled}>
      <legend className="byoc-ctrl-choice__legend">{component.label}</legend>
      {component.options.map((option, index) => {
        const selected = picked === index;
        return (
          <button
            // Options are plain strings and may repeat: the position is their identity.
            key={index}
            type="button"
            className={`byoc-ctrl-choice__option${selected ? " is-selected" : ""}`}
            aria-pressed={selected}
            onClick={() => {
              if (selected) return;
              setPick({ options: component.options, index });
              onInput(component.id, { index });
            }}
          >
            <span className="byoc-ctrl-choice__mark" aria-hidden="true">
              {selected ? "✓" : ""}
            </span>
            {option}
          </button>
        );
      })}
    </fieldset>
  );
}
