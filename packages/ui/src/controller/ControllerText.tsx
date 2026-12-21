import { useId, useRef, useState } from "react";
import { MAX_TEXT_LENGTH, type TextComponent, type TextValue } from "@byoc/protocol";
import { charactersLeft, textToSend } from "./text-choice";

interface Props {
  component: TextComponent;
  onInput: (componentId: string, value: TextValue) => void;
}

/**
 * A text field with a Send button (E6-03), for answers and chat. Enter or Send sends
 * `{ text }` without the spaces around it, empties the field and keeps the keyboard open for the
 * next message. The server hides offensive words before the game gets the text (E11-04).
 */
export function ControllerText({ component, onInput }: Props) {
  const id = useId();
  const field = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState("");
  const [lastSent, setLastSent] = useState("");
  const maxLength = component.maxLength ?? MAX_TEXT_LENGTH;

  return (
    <form
      className="byoc-ctrl-text"
      onSubmit={(event) => {
        event.preventDefault();
        const text = textToSend(draft, maxLength);
        if (component.disabled) return;
        if (text === null) {
          field.current?.focus();
          return;
        }
        onInput(component.id, { text });
        setDraft("");
        setLastSent(text);
        field.current?.focus();
      }}
    >
      <label className="byoc-ctrl-text__label" htmlFor={`${id}-field`}>
        {component.label}
      </label>
      <div className="byoc-ctrl-text__row">
        <input
          ref={field}
          id={`${id}-field`}
          className="byoc-ctrl-text__field"
          type="text"
          value={draft}
          maxLength={maxLength}
          placeholder={component.placeholder}
          disabled={component.disabled}
          autoComplete="off"
          enterKeyHint="send"
          aria-describedby={`${id}-left`}
          onChange={(event) => setDraft(event.target.value)}
        />
        <button type="submit" className="byoc-ctrl-button" disabled={component.disabled}>
          Send
        </button>
      </div>
      <p id={`${id}-left`} className="byoc-ctrl-text__left">
        {charactersLeft(draft.length, maxLength)}
      </p>
      <p className="byoc-ctrl-visually-hidden" role="status">
        {lastSent && `Sent: ${lastSent}`}
      </p>
    </form>
  );
}
