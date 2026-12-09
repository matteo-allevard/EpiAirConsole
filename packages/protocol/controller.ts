// Controller layouts: the JSON a game sends to describe a phone's controller (ADR 0005, §5).
// Pure types and validators, shared by the server (input validation), the controller app
// (rendering) and the SDK.

/**
 * Components the platform can draw today. A subset of CONTROLLER_COMPONENTS in manifest.ts,
 * which lists every component of ADR 0005 §5; the others arrive with their own stories.
 */
export const CONTROLLER_COMPONENT_TYPES = ["label", "button", "dpad", "joystick"] as const;
export type ControllerComponentType = (typeof CONTROLLER_COMPONENT_TYPES)[number];

export const DIRECTIONS = ["up", "down", "left", "right"] as const;
export type Direction = (typeof DIRECTIONS)[number];

/** Analog controls (joystick, touch, sensors) send at most this many messages per second. */
export const MAX_ANALOG_RATE_HZ = 30;

/** Minimum size of a touch target on the phone, in CSS pixels (WCAG 2.2, subject). */
export const MIN_TOUCH_TARGET_PX = 44;

interface ComponentBase {
  /** Unique within the layout. Inputs and updates refer to it. */
  id: string;
  /** Shown but not usable; inputs on it are rejected. */
  disabled?: boolean;
  /** Not shown; inputs on it are rejected. */
  hidden?: boolean;
}

export interface LabelComponent extends ComponentBase {
  type: "label";
  text: string;
}

export interface ButtonComponent extends ComponentBase {
  type: "button";
  /** Read by screen readers, and shown when there is no icon. */
  label: string;
  /** Optional short text or emoji shown instead of the label. */
  icon?: string;
  /** "large" fills the available width; use it for the main action. */
  size?: "normal" | "large";
}

export interface DpadComponent extends ComponentBase {
  type: "dpad";
  label: string;
}

export interface JoystickComponent extends ComponentBase {
  type: "joystick";
  label: string;
}

export type LayoutComponent =
  | LabelComponent
  | ButtonComponent
  | DpadComponent
  | JoystickComponent;

export interface ControllerLayout {
  id: string;
  /** Orientation the layout is designed for. The phone tries to lock it, or asks to rotate. */
  orientation?: "portrait" | "landscape";
  components: LayoutComponent[];
}

/** What the phone sends for each interactive component type. */
export interface ButtonValue {
  pressed: boolean;
}
export interface DpadValue {
  direction: Direction | null;
}
/** x: -1 (left) to 1 (right). y: -1 (up) to 1 (down), like the Gamepad API. */
export interface JoystickValue {
  x: number;
  y: number;
}
export type ControllerInputValue = ButtonValue | DpadValue | JoystickValue;

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

const isNonEmptyString = (v: unknown): v is string => typeof v === "string" && v.trim() !== "";

const isUnitNumber = (v: unknown): v is number =>
  typeof v === "number" && Number.isFinite(v) && v >= -1 && v <= 1;

/**
 * Checks a layout sent by a game. Returns the list of problems, empty when the layout is valid.
 * Every component needs a unique id; every interactive component needs a label for screen readers.
 */
export function validateControllerLayout(layout: unknown): string[] {
  if (!isRecord(layout)) return ["layout must be an object"];

  const errors: string[] = [];
  if (!isNonEmptyString(layout.id)) errors.push("layout.id must be a non-empty string");
  if (
    layout.orientation !== undefined &&
    layout.orientation !== "portrait" &&
    layout.orientation !== "landscape"
  ) {
    errors.push('layout.orientation must be "portrait" or "landscape"');
  }
  if (!Array.isArray(layout.components)) {
    errors.push("layout.components must be an array");
    return errors;
  }

  const seen = new Set<string>();
  layout.components.forEach((component: unknown, index: number) => {
    const where = `components[${index}]`;
    if (!isRecord(component)) {
      errors.push(`${where} must be an object`);
      return;
    }
    const { id, type } = component;
    if (!isNonEmptyString(id)) {
      errors.push(`${where}.id must be a non-empty string`);
    } else if (seen.has(id)) {
      errors.push(`${where}.id "${id}" is used twice`);
    } else {
      seen.add(id);
    }
    if (!CONTROLLER_COMPONENT_TYPES.includes(type as ControllerComponentType)) {
      errors.push(`${where}.type "${String(type)}" is not a known component type`);
      return;
    }
    if (type === "label") {
      if (typeof component.text !== "string") errors.push(`${where}.text must be a string`);
    } else if (!isNonEmptyString(component.label)) {
      errors.push(`${where}.label is required: screen readers read it`);
    }
    if (type === "button" && component.size !== undefined) {
      if (component.size !== "normal" && component.size !== "large") {
        errors.push(`${where}.size must be "normal" or "large"`);
      }
    }
  });
  return errors;
}

/**
 * Checks a value sent by a phone for a component of the layout it currently shows.
 * Disabled, hidden and display-only components accept no input.
 */
export function validateControllerInput(component: LayoutComponent, value: unknown): boolean {
  if (component.disabled || component.hidden || !isRecord(value)) return false;

  switch (component.type) {
    case "button":
      return typeof value.pressed === "boolean";
    case "dpad":
      return value.direction === null || DIRECTIONS.includes(value.direction as Direction);
    case "joystick":
      return isUnitNumber(value.x) && isUnitNumber(value.y);
    case "label":
      return false;
  }
}
